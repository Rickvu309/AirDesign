import { extname } from "node:path"
import { fileURLToPath } from "node:url"
import { Worker } from "node:worker_threads"

import { screenshotBytes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { FontSource } from "../platform/font-source.js"
import type { Asked, FromPainter, Made, ToPainter } from "./picture-wire.js"

export const pictureLimits = {
  layers: 1_500,
  ms: 5_000,
  heapMb: 512,
  memoryMb: 1_024,
  waiting: 12,
  waitMs: 15_000,
  idleMs: 60_000,
  heldBytes: 32_000_000,
  width: 1_280,
  height: 2_560,
} as const

export type PictureLimits = { readonly [Key in keyof typeof pictureLimits]: number }

export type PictureSources = {
  readonly fonts: Pick<FontSource, "family" | "file">
  readonly asset: (sha256: string) => Promise<Uint8Array | undefined>
}

export type ServerShot = string | { readonly failure: "fonts" } | { readonly failure: "refused"; readonly note: string }

type Job = {
  readonly id: number
  readonly key: string
  readonly fold: unknown
  readonly slide: doom.NodeId
  readonly width: number
  readonly height: number
  readonly sources: PictureSources
  readonly queued: number
  readonly resolve: (shot: ServerShot) => void
}

const sha256 = /^[0-9a-f]{64}$/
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
const workerFile = new URL(`./picture-worker${extname(ownFile)}`, import.meta.url)
const fromSource = extname(ownFile) === ".ts"
const sourceHooks = new URL("../source-hooks.ts", import.meta.url).href

type RenderIcons = { readonly paintedIcon: (name: string, tint: doom.Hex | undefined) => Promise<unknown> }
let icons: Promise<RenderIcons> | undefined

export function safeAsset(sources: PictureSources, name: string): Promise<Uint8Array | undefined> {
  return sha256.test(name) ? sources.asset(name) : Promise.resolve(undefined)
}

export class ServerPictures {
  private worker: Worker | undefined
  private running: { readonly job: Job; readonly stop: () => void } | undefined
  private readonly waiting: Job[] = []
  private readonly held = new Map<string, string>()
  private heldBytes = 0
  private idle: NodeJS.Timeout | undefined
  private nextId = 0
  private readonly limits: PictureLimits
  private readonly now: () => number

  constructor(limits: PictureLimits = pictureLimits, now: () => number = Date.now) {
    this.limits = limits
    this.now = now
  }

  paint(key: string, fold: doom.Doom, slide: doom.NodeId, sources: PictureSources): Promise<ServerShot> {
    const held = this.held.get(key)
    if (held !== undefined) {
      this.held.delete(key)
      this.held.set(key, held)
      return Promise.resolve(held)
    }
    const layers = doom.descendantsOf(fold, slide).length
    if (layers > this.limits.layers)
      return Promise.resolve(heavy(slide, `${counted(layers)} layers, at most ${counted(this.limits.layers)}`))
    if (this.waiting.length >= this.limits.waiting) return Promise.resolve(busy(slide))
    const { size } = doom.deckOf(fold)
    const scale = Math.min(1, this.limits.width / size.w, this.limits.height / size.h)
    const width = Math.max(1, Math.round(size.w * scale))
    const height = Math.max(1, Math.min(this.limits.height, Math.ceil((width * size.h) / size.w)))
    return new Promise((resolve) => {
      this.waiting.push({
        id: this.nextId++,
        key,
        fold: doom.foldToJson(fold),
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
    await this.worker?.terminate()
    this.worker = undefined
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

  private start(): Worker {
    const worker = new Worker(workerFile, {
      execArgv: fromSource ? ["--import", sourceHooks] : [],
      resourceLimits: { maxOldGenerationSizeMb: this.limits.heapMb, maxYoungGenerationSizeMb: 32 },
    })
    worker.unref()
    worker.on("message", (message: FromPainter) => {
      const running = this.running
      if (running === undefined || this.worker !== worker) return
      if ("done" in message) {
        if (message.done === running.job.id) this.finish(running.job, message.made)
        return
      }
      void this.answer(worker, running.job, message.ask, message.question)
    })
    const lost = (error?: Error) => {
      if (this.worker !== worker) return
      this.worker = undefined
      const running = this.running
      if (running === undefined) return
      const memory = (error as { code?: string } | undefined)?.code === "ERR_WORKER_OUT_OF_MEMORY"
      this.end(running.job, memory ? heavy(running.job.slide, this.memoryWhy()) : unpainted(running.job.slide))
    }
    worker.on("error", lost)
    worker.on("exit", () => lost())
    return worker
  }

  private memoryWhy(): string {
    return `painting needed over ${counted(this.limits.memoryMb)} MB`
  }

  private async answer(worker: Worker, job: Job, ask: number, question: Asked): Promise<void> {
    let reply: ToPainter
    try {
      reply = { answer: ask, value: await this.asked(job.sources, question) }
    } catch {
      reply = { answer: ask, failed: true }
    }
    if (this.worker === worker && this.running?.job === job) worker.postMessage(reply)
  }

  private async asked(sources: PictureSources, question: Asked): Promise<unknown> {
    if (question.kind === "family") return sources.fonts.family(question.name)
    if (question.kind === "file") {
      const bytes = await sources.fonts.file(question.name, question.file)
      return bytes === undefined ? undefined : new Uint8Array(bytes)
    }
    if (question.kind === "asset") return safeAsset(sources, question.name)
    icons ??= import("@airdesign/render") as Promise<RenderIcons>
    return (await icons).paintedIcon(question.name, question.tint)
  }

  private pump(): void {
    if (this.running !== undefined) return
    clearTimeout(this.idle)
    let job = this.waiting.shift()
    while (job !== undefined && this.now() - job.queued > this.limits.waitMs) {
      job.resolve(busy(job.slide))
      job = this.waiting.shift()
    }
    if (job === undefined) {
      this.idle = setTimeout(() => {
        const worker = this.worker
        this.worker = undefined
        void worker?.terminate()
      }, this.limits.idleMs)
      this.idle.unref()
      return
    }
    let worker: Worker
    try {
      worker = this.worker ?? this.start()
    } catch {
      job.resolve(unpainted(job.slide))
      this.pump()
      return
    }
    this.worker = worker
    const current = job
    const baseline = process.memoryUsage.rss()
    const kill = (shot: ServerShot) => {
      if (this.running?.job !== current) return
      this.worker = undefined
      void worker.terminate()
      this.end(current, shot)
    }
    const deadline = setTimeout(
      () => kill(heavy(current.slide, `painting took over ${counted(this.limits.ms / 1000)} s`)),
      this.limits.ms,
    )
    const watch = setInterval(() => {
      if (process.memoryUsage.rss() - baseline > this.limits.memoryMb * 1_048_576)
        kill(heavy(current.slide, this.memoryWhy()))
    }, 20)
    this.running = {
      job: current,
      stop: () => {
        clearTimeout(deadline)
        clearInterval(watch)
      },
    }
    worker.postMessage({
      job: {
        id: current.id,
        fold: current.fold,
        slide: current.slide,
        width: current.width,
        height: current.height,
        bytes: screenshotBytes,
      },
    } satisfies ToPainter)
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
