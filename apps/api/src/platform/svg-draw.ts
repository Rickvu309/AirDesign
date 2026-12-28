import { type ChildProcess, fork } from "node:child_process"
import { realpathSync } from "node:fs"
import { extname } from "node:path"
import { fileURLToPath } from "node:url"
import { type inkBox, limits, type PixelSize } from "@airdesign/doom"

import { DrawingBudget, type Budget, type Hold } from "./drawing-budget.js"

export { DrawingBudget, newcomer } from "./drawing-budget.js"
import { FairQueue, type Shares } from "./fair-queue.js"

export type SvgAsk = {
  readonly bytes: Uint8Array
  readonly density: number
  readonly width: number
  readonly height: number
  readonly fit: "fill" | "inside"
  readonly crop?: Crop
}

export type Crop = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export type Drawn = { readonly rgba: Uint8Array; readonly width: number; readonly height: number }

export type Cut = {
  readonly width: number
  readonly height: number
  readonly ink: ReturnType<typeof inkBox>
  readonly cut?: Uint8Array
}

type Refused = { readonly refusal: "type" | "size" }

export type Accepted = { readonly bytes: Uint8Array; readonly width: number; readonly height: number } | Refused

export type Viewed =
  | { readonly kind: "svg"; readonly bytes: Uint8Array }
  | { readonly kind: "png"; readonly bytes: Uint8Array; readonly width: number; readonly height: number }
  | Refused

export type PictureAsk =
  | ({ readonly op: "draw" } & SvgAsk)
  | { readonly op: "cut"; readonly bytes: Uint8Array }
  | { readonly op: "accept"; readonly bytes: Uint8Array }
  | { readonly op: "size"; readonly bytes: Uint8Array }
  | { readonly op: "plain"; readonly bytes: Uint8Array; readonly room: PixelSize }
  | { readonly op: "view"; readonly bytes: Uint8Array; readonly side: number }
  | { readonly op: "shrink"; readonly bytes: Uint8Array; readonly width: number; readonly height: number }
  | { readonly op: "photo"; readonly photo: unknown }

type Shrunk = { readonly whole: true } | { readonly small: Uint8Array }

type Done = Shrunk | Drawn | Cut | Accepted | Viewed | { readonly photo: unknown }

export type PictureDone = { readonly id: number } & (Done | { readonly failed: true })

export type PictureReady = { readonly ready: true }

export type PictureAsked = PictureAsk & { readonly id: number; readonly pixels: number }

type PictureLimits = Shares & {
  readonly startMs: number
  readonly drawMs: number
  readonly readMs: number
  readonly memoryMb: number
  readonly idleMs: number
}

export const busy = "busy"

export const spent = "spent"

export const pictureLimits: PictureLimits = {
  startMs: 15_000,
  drawMs: 3_000,
  readMs: 10_000,
  memoryMb: 512,
  perLane: 4,
  anonymous: 4,
  total: 16,
  ceiling: 32,
  idleMs: 60_000,
}

const ownFile = fileURLToPath(import.meta.url)
const childFile = new URL(`./svg-draw-child${extname(ownFile)}`, import.meta.url)
const sourceHooks = new URL("../source-hooks.ts", import.meta.url).href
const appFolder = fileURLToPath(new URL("../../../../", import.meta.url))
const svgFonts = fileURLToPath(new URL("../../fonts/svg-fonts.conf", import.meta.url))

type Settled = Done | undefined
type Job = {
  readonly ask: PictureAsk
  readonly lane: string
  readonly hold: Hold | undefined
  readonly settle: (done: Settled) => void
}

type WorkerOptions = {
  readonly limits?: PictureLimits
  readonly file?: URL
  readonly budget?: Budget
  readonly now?: () => number
}

export class PictureWorker {
  private child: ChildProcess | undefined
  private ready = false
  private current: { readonly id: number; readonly job: Job; deadline: NodeJS.Timeout; started?: number } | undefined
  private idle: NodeJS.Timeout | undefined
  private nextId = 0
  private readonly queue: FairQueue<Job>
  private readonly limits: PictureLimits
  private readonly file: URL
  private readonly now: () => number
  readonly budget: Budget

  constructor(options: WorkerOptions = {}) {
    this.limits = options.limits ?? pictureLimits
    this.file = options.file ?? childFile
    this.now = options.now ?? (() => this.budget.time?.() ?? 0)
    this.budget = options.budget ?? new DrawingBudget({})
    this.queue = new FairQueue(this.limits)
  }

  draw(lane: string, ask: SvgAsk): Promise<Drawn | undefined | Turned> {
    return this.asked(lane, { op: "draw", ...ask }, true) as Promise<Drawn | undefined | Turned>
  }

  cut(lane: string, bytes: Uint8Array): Promise<Cut | Refused | undefined | Turned> {
    return this.asked(lane, { op: "cut", bytes }, true) as Promise<Cut | Refused | undefined | Turned>
  }

  accept(lane: string, bytes: Uint8Array): Promise<Accepted | undefined | Turned> {
    return this.asked(lane, { op: "accept", bytes }, true) as Promise<Accepted | undefined | Turned>
  }

  size(lane: string, bytes: Uint8Array): Promise<Accepted | undefined | typeof busy> {
    return this.asked(lane, { op: "size", bytes }, false) as Promise<Accepted | undefined | typeof busy>
  }

  view(lane: string, bytes: Uint8Array, side: number, fresh = false): Promise<Viewed | undefined | Turned> {
    return this.asked(lane, { op: "view", bytes, side }, fresh) as Promise<Viewed | undefined | Turned>
  }

  plain(lane: string, bytes: Uint8Array, room: PixelSize): Promise<Viewed | undefined | typeof busy> {
    return this.asked(lane, { op: "plain", bytes, room }, false) as Promise<Viewed | undefined | typeof busy>
  }

  shrink(lane: string, bytes: Uint8Array, room: PixelSize): Promise<Shrunk | undefined | typeof busy> {
    return this.asked(lane, { op: "shrink", bytes, ...room }, false) as Promise<Shrunk | undefined | typeof busy>
  }

  async photo<Answer>(lane: string, photo: unknown): Promise<Answer | undefined | Turned> {
    const done = await this.asked(lane, { op: "photo", photo }, true)
    return typeof done === "object" && "photo" in done ? (done.photo as Answer) : (done as undefined | Turned)
  }

  private killMs(ask: PictureAsk): number {
    return ask.op === "draw" || ask.op === "accept" ? this.limits.drawMs : this.limits.readMs
  }

  private async asked(lane: string, ask: PictureAsk, fresh: boolean): Promise<Settled | Turned> {
    const hold = fresh ? await this.budget.admit(lane) : undefined
    if (fresh && hold === undefined) return spent
    return new Promise((settle) => {
      if (!this.queue.add(lane, { ask, lane, hold, settle })) {
        this.budget.spend(lane, 0, hold)
        settle(busy)
        return
      }
      this.pump()
    })
  }

  private stop(): void {
    this.child?.kill("SIGKILL")
    this.child = undefined
  }

  private finish(done: Settled): void {
    if (this.current === undefined) return
    clearTimeout(this.current.deadline)
    const { job, started } = this.current
    this.current = undefined
    this.budget.spend(job.lane, started === undefined ? 0 : this.now() - started, job.hold)
    job.settle(done)
    this.pump()
  }

  private stopIn(ms: number): NodeJS.Timeout {
    return setTimeout(() => {
      this.stop()
      this.finish(undefined)
    }, ms)
  }

  private loaded(): void {
    this.ready = true
    if (this.current === undefined) return
    clearTimeout(this.current.deadline)
    this.current.deadline = this.stopIn(this.killMs(this.current.job.ask))
    this.current.started = this.now()
  }

  private start(): ChildProcess {
    this.ready = false
    const started = fork(fileURLToPath(this.file), [String(this.limits.memoryMb)], {
      execArgv: [
        ...(extname(this.file.pathname) === ".ts" ? ["--import", sourceHooks] : []),
        "--permission",
        `--allow-fs-read=${appFolder}`,
        `--allow-fs-read=${realpathSync(appFolder)}`,
        "--allow-addons",
      ],
      env: { FONTCONFIG_FILE: svgFonts },
      serialization: "advanced",
      stdio: ["ignore", "ignore", "ignore", "ipc"],
    })
    started.unref()
    started.channel?.unref()
    started.on("message", (done: PictureDone | PictureReady) => {
      if (this.child !== started) return
      if ("ready" in done) this.loaded()
      else if (this.current?.id === done.id) this.finish("failed" in done ? undefined : done)
    })
    const lost = () => {
      if (this.child !== started) return
      this.child = undefined
      this.finish(undefined)
    }
    started.on("error", lost)
    started.on("exit", lost)
    return started
  }

  private pump(): void {
    if (this.current !== undefined) return
    clearTimeout(this.idle)
    const job = this.queue.next()
    if (job === undefined) {
      this.idle = setTimeout(() => this.stop(), this.limits.idleMs)
      this.idle.unref()
      return
    }
    let child: ChildProcess
    try {
      child = this.child ??= this.start()
    } catch {
      job.settle(undefined)
      this.pump()
      return
    }
    const id = this.nextId++
    this.current = this.ready
      ? { id, job, deadline: this.stopIn(this.killMs(job.ask)), started: this.now() }
      : { id, job, deadline: this.stopIn(this.limits.startMs) }
    const asked: PictureAsked = { ...job.ask, id, pixels: limits.pixels }
    child.send(asked)
  }
}

type Turned = typeof busy | typeof spent

export const drawingBudget = new DrawingBudget({})

const shared = new PictureWorker({ budget: drawingBudget })

export const drawSvg = (lane: string, ask: SvgAsk) => shared.draw(lane, ask)

export const cutRaster = (lane: string, bytes: Uint8Array) => shared.cut(lane, bytes)

export const acceptSvg = (lane: string, bytes: Uint8Array) => shared.accept(lane, bytes)

export const sizeSvg = (lane: string, bytes: Uint8Array) => shared.size(lane, bytes)

export const viewSvg = (lane: string, bytes: Uint8Array, side: number, fresh = false) =>
  shared.view(lane, bytes, side, fresh)

const photos = new PictureWorker({ limits: { ...pictureLimits, perLane: 5, anonymous: 5 } })

export const shrinkRaster = (lane: string, bytes: Uint8Array, room: PixelSize) => photos.shrink(lane, bytes, room)

const plains = new PictureWorker({
  limits: { ...pictureLimits, readMs: 3_000, perLane: 64, anonymous: 64, total: 128, ceiling: 256 },
})

export const plainDrawing = (lane: string, bytes: Uint8Array, room: PixelSize) => plains.plain(lane, bytes, room)
