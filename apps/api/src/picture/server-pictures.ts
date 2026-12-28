import { type ChildProcess, fork } from "node:child_process"
import { readFileSync, realpathSync, writeFileSync } from "node:fs"
import { extname } from "node:path"
import { fileURLToPath } from "node:url"

import {
  readStoredPicture,
  screenshotBytes,
  type ExportFormat,
  type ScreenshotView,
  type StoredPicture,
} from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { paperOf } from "@airdesign/taste"

import type { FontSource } from "../platform/font-source.js"
import { cardLook, FilmCards, filmCardSize, type HeldCard } from "./film-cards.js"
import type { Asked, FilmMade, FromPainter, Halt, Made, SheetJob, ToPainter } from "./picture-wire.js"
import { type SentFold, sentFold } from "./sent-fold.js"

export { filmCardSize }

export const pictureLimits = {
  ms: 5_000,
  startMs: 15_000,
  exportMsPerSlide: 2_000,
  heapMb: 512,
  memoryMb: 1_024,
  waiting: 12,
  waitingPerAccount: 4,
  waitMs: 15_000,
  idleMs: 60_000,
  restMs: 900_000,
  restMb: 256,
  heldBytes: 32_000_000,
  fileMb: 320,
  width: 1_280,
  height: 2_560,
} as const

export type PictureLimits = { readonly [Key in keyof typeof pictureLimits]: number }

export type PictureSources = {
  readonly fonts: Pick<FontSource, "family" | "file">
  readonly asset: (sha256: StoredPicture) => Promise<Uint8Array | undefined>
}

type ServerShot =
  | string
  | { readonly failure: "fonts" }
  | { readonly failure: "refused"; readonly note: string; readonly viewOnly?: true }

export type PictureRequest = {
  readonly account: string
  readonly key: string
  readonly fold: doom.Doom
  readonly slide: doom.NodeId
  readonly width?: number
  readonly view?: ScreenshotView
  readonly whole?: true
  readonly sources: PictureSources
}

type ExportRequest = {
  readonly account: string
  readonly fold: doom.Doom
  readonly format: ExportFormat
  readonly slides: readonly doom.NodeId[]
  readonly sources: PictureSources
}

type FilmRequest = {
  readonly account: string
  readonly key: string
  readonly fold: doom.Doom
  readonly shots: readonly doom.NodeId[]
  readonly beats?: readonly number[]
  readonly bytes: number
  readonly sources: PictureSources
}

type CardRequest = Pick<FilmRequest, "key" | "fold" | "shots" | "sources">

export type ServerFilm =
  | Pick<FilmMade, "sheets" | "film" | "notes">
  | { readonly failure: "fonts" }
  | { readonly failure: "refused"; readonly note: string }

type ServerExport =
  | { readonly file: string; readonly bytes: Uint8Array }
  | { readonly failure: "fonts" | "busy" | "failed" }
  | { readonly failure: "heavy"; readonly why: string }

type Work = {
  readonly account: string
  readonly fold?: doom.Doom
  readonly sources?: PictureSources
  readonly ms: number
  readonly job: (id: number, sent: { readonly fold?: SentFold }) => ToPainter
  readonly done: (made: Made) => void
  readonly halt: (why: Halt) => void
}

type Job = Work & { readonly id: number; readonly late: NodeJS.Timeout }

const heldFilms = 16
const cardAccount = "link cards"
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
const outside = (layer: string): ServerShot => ({
  failure: "refused",
  viewOnly: true,
  note: `No screenshot of ${layer}: no part of it shows on the slide. Use get for its box, or take the whole slide.`,
})
const oversized = (slide: doom.NodeId): ServerShot => ({
  failure: "refused",
  viewOnly: true,
  note: `No screenshot of ${slide}: the picture is too detailed for the size limit. Ask for a smaller width.`,
})
const unviewed = (slide: doom.NodeId, why: Exclude<Halt, "busy">): ServerShot => ({
  failure: "refused",
  note: `No zoomed or ruled screenshot of ${slide}: ${why === "lost" ? "the server could not paint it" : `it is too heavy for the server to paint (${why.heavy})`}. Use get for measured boxes and problems, or take the whole slide while it is open in an AirDesign tab.`,
})
const shotHalted = (slide: doom.NodeId, why: Halt, view: ScreenshotView | undefined): ServerShot =>
  why === "busy"
    ? busy(slide)
    : view !== undefined
      ? unviewed(slide, why)
      : why === "lost"
        ? unpainted(slide)
        : heavy(slide, why.heavy)
const exportHalted = (why: Halt): ServerExport =>
  why === "busy" ? { failure: "busy" } : why === "lost" ? { failure: "failed" } : { failure: "heavy", why: why.heavy }
const exportMade = (made: Made): ServerExport =>
  "bytes" in made ? made : { failure: "failure" in made && made.failure === "fonts" ? "fonts" : "failed" }

const whole = (made: Made, parts: readonly Uint8Array[]): Made =>
  "file" in made && parts.length > 0 ? { file: made.file, bytes: Buffer.concat([...parts, made.bytes]) } : made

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
  private ready = false
  private replies: Promise<void> = Promise.resolve()
  private sent: doom.Doom | undefined
  private running: { readonly job: Job; readonly parts: Uint8Array[]; readonly stop: () => void } | undefined
  private readonly waiting: Job[] = []
  private readonly served = new Map<string, number>()
  private turns = 0
  private readonly held = new Map<string, string>()
  private heldBytes = 0
  private readonly films = new Map<string, Extract<ServerFilm, { readonly film: unknown }>>()
  private readonly cards = new FilmCards()
  private idle: NodeJS.Timeout | undefined
  private nextId = 0
  private readonly limits: PictureLimits
  private readonly file: URL
  private readonly first: ServerPictures | undefined

  constructor(limits: PictureLimits = pictureLimits, file: URL = childFile, first?: ServerPictures) {
    this.limits = limits
    this.file = file
    this.first = first
  }

  paint({ account, key, fold, slide, width: asked, view, whole: full, sources }: PictureRequest): Promise<ServerShot> {
    const held = this.held.get(key)
    if (held !== undefined) {
      this.held.delete(key)
      this.held.set(key, held)
      return Promise.resolve(held)
    }
    if (this.full(account)) return Promise.resolve(busy(slide))
    const { size } = doom.deckOf(fold)
    const scale = Math.min(1, (asked ?? this.limits.width) / size.w, this.limits.height / size.h)
    const whole = Math.max(1, Math.round(size.w * scale))
    const width = view?.zoom === undefined ? whole : (asked ?? this.limits.width)
    const height = Math.max(1, Math.min(this.limits.height, Math.ceil((whole * size.h) / size.w)))
    return new Promise((resolve) =>
      this.queue({
        account,
        fold,
        sources,
        ms: this.limits.ms,
        job: (id, sent) => ({
          job: {
            id,
            ...sent,
            slide,
            width,
            height,
            ...(view === undefined ? {} : { view }),
            ...(full === undefined ? {} : { whole: full }),
            bytes: screenshotBytes,
          },
        }),
        done: (made) => {
          if ("data" in made) {
            this.keep(key, made.data)
            resolve(made.data)
          } else if ("failure" in made && made.failure === "fonts") resolve({ failure: "fonts" })
          else if ("failure" in made && made.failure === "outside")
            resolve(outside(typeof view?.zoom === "string" ? view.zoom : slide))
          else if ("failure" in made && made.failure === "bytes") resolve(oversized(slide))
          else resolve(shotHalted(slide, "lost", view))
        },
        halt: (why) => resolve(shotHalted(slide, why, view)),
      }),
    )
  }

  film({ account, key, fold, shots, beats, bytes, sources }: FilmRequest): Promise<ServerFilm> {
    const held = this.films.get(key)
    if (held !== undefined) return Promise.resolve(held)
    const refused = (why: string) =>
      ({ failure: "refused", note: `No pictures of the film's moments: ${why}.` }) as const
    const [painting, failed] = [
      refused("the server is painting other slides. Ask again in a few seconds"),
      refused("the server could not draw them. Use get for the moves and their problems"),
    ]
    if (this.full(account)) return Promise.resolve(painting)
    return new Promise((resolve) =>
      this.queue({
        account,
        fold,
        sources,
        ms: this.limits.ms * 2,
        job: (id, sent) => ({ film: { id, ...sent, shots, beats, bytes } }),
        done: (made) => {
          if ("film" in made) {
            const { missing, ...film } = made
            if (!missing) this.films.set(key, film)
            const [oldest] = this.films.keys()
            if (this.films.size > heldFilms && oldest !== undefined) this.films.delete(oldest)
            resolve(film)
          } else resolve("failure" in made && made.failure === "fonts" ? { failure: "fonts" } : failed)
        },
        halt: (why) =>
          resolve(
            why === "busy"
              ? painting
              : why === "lost"
                ? failed
                : refused(
                    `${shots.length === 1 ? "the shot" : "the film"} is too heavy to draw at once (${why.heavy}). ${shots.length === 1 ? "Use get for the moves and their problems" : "Ask for one shot"}`,
                  ),
          ),
      }),
    )
  }

  card(asked: CardRequest): Promise<HeldCard> {
    return this.cards.card(asked.key, () => this.drawCard(asked))
  }

  cardFailed(key: string): boolean {
    return this.cards.failed(key)
  }

  private drawCard({ fold, shots, sources }: CardRequest): Promise<Made | Halt> {
    if (this.full(cardAccount)) return Promise.resolve("busy")
    return new Promise((resolve) =>
      this.queue({
        account: cardAccount,
        fold,
        sources,
        ms: this.limits.ms * 2,
        job: (id, sent) => ({ card: { id, ...sent, shots, ...cardLook } }),
        done: resolve,
        halt: resolve,
      }),
    )
  }

  exportDeck({ account, fold, format, slides, sources }: ExportRequest): Promise<ServerExport> {
    if (this.full(account)) return Promise.resolve({ failure: "busy" })
    const paper = paperOf(doom.deckOf(fold).size)
    return new Promise((resolve) =>
      this.queue({
        account,
        fold,
        sources,
        ms: this.limits.ms + this.limits.exportMsPerSlide * slides.length,
        job: (id, sent) => ({ export: { id, ...sent, format, slides, paper } }),
        done: (made) => resolve(exportMade(made)),
        halt: (why) => resolve(exportHalted(why)),
      }),
    )
  }

  sheet({
    account,
    tiles,
    size,
    bytes,
    large,
  }: Omit<SheetJob, "id"> & { readonly account: string }): Promise<string | undefined> {
    if (this.full(account)) return Promise.resolve(undefined)
    return new Promise((resolve) =>
      this.queue({
        account,
        ms: this.limits.ms,
        job: (id) => ({ sheet: { id, tiles, size, bytes, large } }),
        done: (made) => resolve("data" in made ? made.data : undefined),
        halt: () => resolve(undefined),
      }),
    )
  }

  private full(account: string): boolean {
    const mine = this.waiting.filter((job) => job.account === account).length
    return mine >= this.limits.waitingPerAccount || (mine > 0 && this.waiting.length >= this.limits.waiting)
  }

  private queue(work: Work): void {
    const id = this.nextId++
    const late = setTimeout(() => {
      const at = this.waiting.findIndex((job) => job.id === id)
      if (at !== -1) this.waiting.splice(at, 1)
      work.halt("busy")
    }, this.limits.waitMs)
    this.waiting.push({ ...work, id, late })
    this.pump()
  }

  painting(): number {
    return this.waiting.length + (this.running === undefined ? 0 : 1)
  }

  async close(): Promise<void> {
    clearTimeout(this.idle)
    for (const job of this.waiting.splice(0)) {
      clearTimeout(job.late)
      job.halt("busy")
    }
    this.running?.stop()
    this.stopChild()
  }

  private rest(): void {
    if (this.running === undefined) this.stopChild()
  }

  private retire(): void {
    const { restMb, restMs } = this.limits
    if (this.first !== undefined || (residentMb(this.child?.pid) ?? Infinity) > restMb) return this.stopChild()
    this.idle = setTimeout(() => this.stopChild(), restMs)
    this.idle.unref()
  }

  private weigh(child: ChildProcess): void {
    if (this.child !== child) return
    const own = residentMb(child.pid) ?? 0
    const total = () => own + (residentMb(this.first?.child?.pid) ?? 0)
    if (total() <= this.limits.memoryMb) return
    this.first?.rest()
    if (total() > this.limits.memoryMb) this.drop(own > this.limits.memoryMb ? { heavy: this.memoryWhy() } : "busy")
  }

  private drop(why: Halt): void {
    const running = this.running
    this.stopChild()
    if (running !== undefined) this.end(running.job, () => running.job.halt(why))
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
    this.ready = false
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
      if (this.child !== child) return
      if ("ready" in message) {
        this.ready = true
        if (this.running !== undefined) this.begin(child, this.running.job)
        return
      }
      const running = this.running
      if (running === undefined) return
      const { job, parts } = running
      if ("part" in message) {
        if (message.part === job.id) this.collect(parts, message.bytes)
        return
      }
      if ("done" in message) {
        if (message.done === job.id) this.end(job, () => job.done(whole(message.made, parts)))
        return
      }
      this.answer(child, job, message.ask, message.question)
    })
    const lost = (_code?: number | null, signal?: NodeJS.Signals | null) => {
      if (this.child !== child) return
      this.child = undefined
      this.sent = undefined
      const running = this.running
      if (running === undefined) return
      const why = signal === "SIGABRT" || signal === "SIGKILL" ? { heavy: this.memoryWhy() } : "lost"
      this.end(running.job, () => running.job.halt(why))
    }
    const watch = setInterval(() => this.weigh(child), 25)
    watch.unref()
    child.on("error", () => {
      clearInterval(watch)
      lost()
    })
    child.on("exit", lost)
    child.on("exit", () => clearInterval(watch))
    return child
  }

  private collect(parts: Uint8Array[], bytes: Uint8Array): void {
    parts.push(bytes)
    const total = parts.reduce((sum, part) => sum + part.length, 0)
    if (total > this.limits.fileMb * 1_048_576)
      this.drop({ heavy: `the file grew past ${counted(this.limits.fileMb)} MB` })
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

  private async asked(sources: PictureSources | undefined, question: Asked): Promise<unknown> {
    if (sources === undefined) throw new Error("asked")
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
    const job = this.next()
    if (job === undefined) {
      this.idle = setTimeout(() => this.retire(), this.limits.idleMs)
      this.idle.unref()
      return
    }
    let child: ChildProcess
    try {
      child = this.child ?? this.start()
    } catch {
      job.halt("lost")
      this.pump()
      return
    }
    this.child = child
    if (this.ready) return this.begin(child, job)
    const loading = setTimeout(() => this.drop("lost"), this.limits.startMs)
    this.running = { job, parts: [], stop: () => clearTimeout(loading) }
  }

  private begin(child: ChildProcess, job: Job): void {
    this.running?.stop()
    const deadline = setTimeout(() => this.drop({ heavy: `painting took over ${counted(job.ms / 1000)} s` }), job.ms)
    this.running = { job, parts: [], stop: () => clearTimeout(deadline) }
    const fold = job.fold === undefined || this.sent === job.fold ? {} : { fold: sentFold(job.fold) }
    if (job.fold !== undefined) this.sent = job.fold
    child.send(job.job(job.id, fold))
  }

  private next(): Job | undefined {
    const turn = (job: Job) => this.served.get(job.account) ?? -1
    const job = this.waiting.reduce<Job | undefined>(
      (first, each) => (first === undefined || turn(each) < turn(first) ? each : first),
      undefined,
    )
    if (job === undefined) return undefined
    this.waiting.splice(this.waiting.indexOf(job), 1)
    clearTimeout(job.late)
    for (const account of this.served.keys())
      if (!this.waiting.some((each) => each.account === account)) this.served.delete(account)
    this.served.set(job.account, (this.turns += 1))
    return job
  }

  private end(job: Job, settle: () => void): void {
    if (this.running?.job !== job) return
    this.running.stop()
    this.running = undefined
    settle()
    this.pump()
  }
}
