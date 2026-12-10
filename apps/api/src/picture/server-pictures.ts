import { type ChildProcess, fork } from "node:child_process"
import { readFileSync, realpathSync, writeFileSync } from "node:fs"
import { extname } from "node:path"
import { fileURLToPath } from "node:url"

import { readStoredPicture, screenshotBytes, type StoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { FontSource } from "../platform/font-source.js"
import type { Asked, FromPainter, Made, ToPainter } from "./picture-wire.js"

export const pictureLimits = {
  layers: 1_500,
  ms: 5_000,
  heapMb: 512,
  memoryMb: 1_024,
  waiting: 12,
  waitingPerAccount: 4,
  waitMs: 15_000,
  idleMs: 60_000,
  heldBytes: 32_000_000,
  width: 1_280,
  height: 2_560,
} as const

export type PictureLimits = { readonly [Key in keyof typeof pictureLimits]: number }

export type PictureSources = {
  readonly fonts: Pick<FontSource, "family" | "file">
  readonly asset: (sha256: StoredPicture) => Promise<Uint8Array | undefined>
}

type ServerShot = string | { readonly failure: "fonts" } | { readonly failure: "refused"; readonly note: string }

export type PictureRequest = {
  readonly account: string
  readonly key: string
  readonly fold: doom.Doom
  readonly slide: doom.NodeId
  readonly sources: PictureSources
}

type Job = {
  readonly id: number
  readonly account: string
  readonly key: string
  readonly fold: doom.Doom
  readonly slide: doom.NodeId
  readonly width: number
  readonly height: number
  readonly sources: PictureSources
  readonly queued: number
  readonly resolve: (shot: ServerShot) => void
}

const counted = (value: number) => value.toLocaleString("en")
const getInstead = "Use get for measured boxes and problems, or ask the person to open the deck."
const heavy = (slide: doom.NodeId, why: string): ServerShot => ({
  failure: "refused",
  note: `No screenshot of ${slide}: it is too heavy to paint without an open AirDesign tab (${why}). ${getInstead}`,
})
const busy = (slide: doom.NodeId): ServerShot => ({
  failure: "refused",
  note: `No screenshot of ${slide}: the server is painting other slides. Ask again in a few seconds, or use get for measured boxes and problems.`,
})
const unpainted = (slide: doom.NodeId): ServerShot => ({
  failure: "refused",
  note: `No screenshot of ${slide}: the server could not paint it without an open AirDesign tab. ${getInstead}`,
})

const ownFile = fileURLToPath(import.meta.url)
const childFile = new URL(`./picture-child${extname(ownFile)}`, import.meta.url)
const fromSource = extname(ownFile) === ".ts"
const sourceHooks = new URL("../source-hooks.ts", import.meta.url).href
const appFolder = fileURLToPath(new URL("../../../../", import.meta.url))

function safeAsset(sources: PictureSources, name: string): Promise<Uint8Array | undefined> {
  const stored = readStoredPicture(name)
  return stored === undefined ? Promise.resolve(undefined) : sources.asset(stored)
}

function residentMb(pid: number | undefined): number | undefined {
  try {
    const found = /VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${String(pid)}/status`, "utf8"))
    return found === null ? undefined : Number(found[1]) / 1024
  } catch {
    return undefined
  }
}

export class ServerPictures {
  private child: ChildProcess | undefined
  private replies: Promise<void> = Promise.resolve()
  private sent: doom.Doom | undefined
  private running: { readonly job: Job; readonly stop: () => void } | undefined
  private readonly waiting: Job[] = []
  private readonly served = new Map<string, number>()
  private turns = 0
  private readonly held = new Map<string, string>()
  private heldBytes = 0
  private idle: NodeJS.Timeout | undefined
  private nextId = 0
  private readonly limits: PictureLimits
  private readonly now: () => number
  private readonly file: URL

  constructor(limits: PictureLimits = pictureLimits, now: () => number = Date.now, file: URL = childFile) {
    this.limits = limits
    this.now = now
    this.file = file
  }

  paint({ account, key, fold, slide, sources }: PictureRequest): Promise<ServerShot> {
    const held = this.held.get(key)
    if (held !== undefined) {
      this.held.delete(key)
      this.held.set(key, held)
      return Promise.resolve(held)
    }
    const layers = doom.descendantsOf(fold, slide).length
    if (layers > this.limits.layers)
      return Promise.resolve(heavy(slide, `${counted(layers)} layers, at most ${counted(this.limits.layers)}`))
    const mine = this.waiting.filter((job) => job.account === account).length
    if (mine >= this.limits.waitingPerAccount || (mine > 0 && this.waiting.length >= this.limits.waiting))
      return Promise.resolve(busy(slide))
    const { size } = doom.deckOf(fold)
    const scale = Math.min(1, this.limits.width / size.w, this.limits.height / size.h)
    const width = Math.max(1, Math.round(size.w * scale))
    const height = Math.max(1, Math.min(this.limits.height, Math.ceil((width * size.h) / size.w)))
    return new Promise((resolve) => {
      this.waiting.push({
        id: this.nextId++,
        account,
        key,
        fold,
        slide,
        width,
        height,
        sources,
        queued: this.now(),
        resolve,
      })
      this.pump()
    })
  }

  painting(): number {
    return this.waiting.length + (this.running === undefined ? 0 : 1)
  }

  async close(): Promise<void> {
    clearTimeout(this.idle)
    for (const job of this.waiting.splice(0)) job.resolve(busy(job.slide))
    this.running?.stop()
    this.stopChild()
  }

  private stopChild(): void {
    this.child?.kill("SIGKILL")
    this.child = undefined
    this.sent = undefined
  }

  private keep(key: string, data: string): void {
    this.held.set(key, data)
    this.heldBytes += data.length
    for (const [each, held] of this.held) {
      if (this.heldBytes <= this.limits.heldBytes) break
      this.held.delete(each)
      this.heldBytes -= held.length
    }
  }

  private start(): ChildProcess {
    const child = fork(fileURLToPath(this.file), [String(this.limits.memoryMb)], {
      execArgv: [
        ...(fromSource ? ["--import", sourceHooks] : []),
        `--max-old-space-size=${String(this.limits.heapMb)}`,
        "--permission",
        `--allow-fs-read=${appFolder}`,
        `--allow-fs-read=${realpathSync(appFolder)}`,
        "--allow-addons",
      ],
      env: {},
      serialization: "advanced",
      stdio: ["ignore", "ignore", "ignore", "ipc"],
    })
    child.unref()
    child.channel?.unref()
    try {
      writeFileSync(`/proc/${String(child.pid)}/oom_score_adj`, "1000")
    } catch {}
    child.on("message", (message: FromPainter) => {
      const running = this.running
      if (running === undefined || this.child !== child) return
      if ("done" in message) {
        if (message.done === running.job.id) this.finish(running.job, message.made)
        return
      }
      this.answer(child, running.job, message.ask, message.question)
    })
    const lost = (_code?: number | null, signal?: NodeJS.Signals | null) => {
      if (this.child !== child) return
      this.child = undefined
      this.sent = undefined
      const running = this.running
      if (running === undefined) return
      const { slide } = running.job
      this.end(
        running.job,
        signal === "SIGABRT" || signal === "SIGKILL" ? heavy(slide, this.memoryWhy()) : unpainted(slide),
      )
    }
    child.on("error", () => lost())
    child.on("exit", lost)
    return child
  }

  private memoryWhy(): string {
    return `painting needed over ${counted(this.limits.memoryMb)} MB`
  }

  private answer(child: ChildProcess, job: Job, ask: number, question: Asked): void {
    this.asked(job.sources, question).then(
      (value) => this.reply(child, job, { answer: ask, value }),
      () => this.reply(child, job, { answer: ask, failed: true }),
    )
  }

  private reply(child: ChildProcess, job: Job, reply: ToPainter): void {
    this.replies = this.replies
      .then(() => new Promise((resolve) => setImmediate(resolve)))
      .then(() => {
        if (this.child === child && this.running?.job === job) child.send(reply)
      })
  }

  private async asked(sources: PictureSources, question: Asked): Promise<unknown> {
    if (question.kind === "family") return sources.fonts.family(question.name)
    if (question.kind === "file") {
      const bytes = await sources.fonts.file(question.name, question.file)
      return bytes === undefined ? undefined : new Uint8Array(bytes)
    }
    return safeAsset(sources, question.name)
  }

  private pump(): void {
    if (this.running !== undefined) return
    clearTimeout(this.idle)
    let job = this.next()
    while (job !== undefined && this.now() - job.queued > this.limits.waitMs) {
      job.resolve(busy(job.slide))
      job = this.next()
    }
    if (job === undefined) {
      this.idle = setTimeout(() => this.stopChild(), this.limits.idleMs)
      this.idle.unref()
      return
    }
    let child: ChildProcess
    try {
      child = this.child ?? this.start()
    } catch {
      job.resolve(unpainted(job.slide))
      this.pump()
      return
    }
    this.child = child
    const current = job
    const kill = (shot: ServerShot) => {
      if (this.running?.job !== current) return
      this.stopChild()
      this.end(current, shot)
    }
    const deadline = setTimeout(
      () => kill(heavy(current.slide, `painting took over ${counted(this.limits.ms / 1000)} s`)),
      this.limits.ms,
    )
    const watch = setInterval(() => {
      if ((residentMb(child.pid) ?? 0) > this.limits.memoryMb) kill(heavy(current.slide, this.memoryWhy()))
    }, 25)
    this.running = {
      job: current,
      stop: () => {
        clearTimeout(deadline)
        clearInterval(watch)
      },
    }
    const fold = this.sent === current.fold ? {} : { fold: doom.foldToJson(current.fold) }
    this.sent = current.fold
    child.send({
      job: {
        id: current.id,
        ...fold,
        slide: current.slide,
        width: current.width,
        height: current.height,
        bytes: screenshotBytes,
      },
    } satisfies ToPainter)
  }

  private next(): Job | undefined {
    const turn = (job: Job) => this.served.get(job.account) ?? -1
    const job = this.waiting.reduce<Job | undefined>(
      (first, each) => (first === undefined || turn(each) < turn(first) ? each : first),
      undefined,
    )
    if (job === undefined) return undefined
    this.waiting.splice(this.waiting.indexOf(job), 1)
    for (const account of this.served.keys())
      if (!this.waiting.some((each) => each.account === account)) this.served.delete(account)
    this.served.set(job.account, (this.turns += 1))
    return job
  }

  private finish(job: Job, made: Made): void {
    if ("data" in made) {
      this.keep(job.key, made.data)
      this.end(job, made.data)
    } else if (made.failure === "fonts") this.end(job, { failure: "fonts" })
    else this.end(job, unpainted(job.slide))
  }

  private end(job: Job, shot: ServerShot): void {
    if (this.running?.job !== job) return
    this.running.stop()
    this.running = undefined
    job.resolve(shot)
    this.pump()
  }
}
