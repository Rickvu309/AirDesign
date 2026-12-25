import { type ChildProcess, fork } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { extname } from "node:path"
import { fileURLToPath } from "node:url"

import { unlessAnswered, type Watch, watching } from "./hand-back.js"
import type { FromSvgChild, SvgAnswer, SvgAsked } from "./svg-child.js"
import type { SvgJob, SvgPicture } from "./svg-convert.js"
import type { Refuser } from "./svg-sheet.js"

const svgLimits = {
  ms: 8_000,
  startMs: 10_000,
  waitMs: 10_000,
  idleMs: 60_000,
  heapMb: 384,
  memoryMb: 512,
  atOnce: 2,
  waiting: 12,
} as const

type SvgLimits = { readonly [Key in keyof typeof svgLimits]: number }
type Halt = { readonly halted: "busy" | "time" | "memory" | "lost" | "over"; readonly slowest?: string }
type Done = SvgAnswer | Halt
type Waiting = {
  readonly account: string
  readonly job: SvgJob
  readonly watch: Watch | undefined
  readonly late: NodeJS.Timeout
  readonly settle: (done: Done) => void
}
type Running = Waiting & { readonly id: number; deadline: NodeJS.Timeout; slowest?: string }
type Seat = { readonly child: ChildProcess; ready: boolean; running?: Running | undefined; idle?: NodeJS.Timeout }

const ownFile = fileURLToPath(import.meta.url)
const childFile = new URL(`./svg-child${extname(ownFile)}`, import.meta.url)
const sourceHooks = new URL("../../../apps/api/src/source-hooks.ts", import.meta.url).href
const [installed = "", inModules] = ownFile.split(/[\\/]node_modules[\\/]/)
const readable = inModules === undefined ? fileURLToPath(new URL("../../../", import.meta.url)) : installed
const lookMs = 25

const alive = new Set<ChildProcess>()
const endAll = () => alive.forEach((child) => child.kill("SIGKILL"))

function residentMb(pid: number | undefined): number {
  try {
    return Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${String(pid)}/status`, "utf8"))?.[1] ?? 0) / 1024
  } catch {
    return 0
  }
}

export class SvgPool {
  private readonly seats = new Set<Seat>()
  private readonly waiting: Waiting[] = []
  private nextId = 0
  private readonly limits: SvgLimits
  private readonly file: URL

  constructor(limits: Partial<SvgLimits> = {}, file: URL = childFile) {
    this.limits = { ...svgLimits, ...limits }
    this.file = file
  }

  convert(account: string, job: SvgJob): Promise<Done> {
    if (this.waiting.length >= this.limits.waiting) return Promise.resolve({ halted: "busy" })
    return new Promise((settle) => {
      const late = setTimeout(() => {
        const at = this.waiting.indexOf(asked)
        if (at < 0) return
        this.waiting.splice(at, 1)
        settle({ halted: "busy" })
      }, this.limits.waitMs)
      const asked: Waiting = { account, job, watch: watching(), late, settle }
      this.waiting.push(asked)
      this.pump()
    })
  }

  private pump(): void {
    const drawing = new Set([...this.seats].map(({ running }) => running?.account))
    const at = this.waiting.findIndex(({ account }) => !drawing.has(account))
    if (at < 0) return
    const free = [...this.seats].find(({ running }) => running === undefined)
    if (free === undefined && this.seats.size >= this.limits.atOnce) return
    const [next] = this.waiting.splice(at, 1)
    clearTimeout(next!.late)
    let seat: Seat
    try {
      seat = free ?? this.start()
    } catch {
      next!.settle({ halted: "lost" })
      this.pump()
      return
    }
    clearTimeout(seat.idle)
    const deadline = setTimeout(() => this.stop(seat, "lost"), this.limits.startMs)
    seat.running = { ...next!, id: this.nextId++, deadline }
    if (seat.ready) this.begin(seat, seat.running)
    this.pump()
  }

  private begin(seat: Seat, running: Running): void {
    clearTimeout(running.deadline)
    running.deadline = setTimeout(() => this.stop(seat, "time"), this.limits.ms)
    const asked: SvgAsked = { ...running.job, id: running.id }
    seat.child.send(asked, (error) => {
      if (error !== null) this.stop(seat, "lost")
    })
  }

  private stop(seat: Seat, halted: Halt["halted"]): void {
    if (!this.seats.delete(seat)) return
    seat.child.kill("SIGKILL")
    clearTimeout(seat.idle)
    const { running } = seat
    if (running !== undefined) {
      clearTimeout(running.deadline)
      running.settle({ halted, ...(running.slowest === undefined ? {} : { slowest: running.slowest }) })
    }
    this.pump()
  }

  private finish(seat: Seat, running: Running, answer: SvgAnswer): void {
    clearTimeout(running.deadline)
    seat.running = undefined
    seat.idle = setTimeout(() => this.stop(seat, "over"), this.limits.idleMs)
    seat.idle.unref()
    running.settle(answer)
    this.pump()
  }

  private look(seat: Seat): void {
    const { running } = seat
    if (running === undefined) return
    if (running.watch?.over() === true) this.stop(seat, "over")
    else if (residentMb(seat.child.pid) > this.limits.memoryMb) this.stop(seat, "memory")
  }

  private start(): Seat {
    const child = fork(fileURLToPath(this.file), [String(process.pid)], {
      execArgv: [
        ...(extname(this.file.pathname) === ".ts" ? ["--import", sourceHooks] : []),
        `--max-old-space-size=${String(this.limits.heapMb)}`,
        "--permission",
        "--allow-worker",
        `--allow-fs-read=${readable}`,
      ],
      env: {},
      serialization: "advanced",
      stdio: ["ignore", "ignore", "ignore", "ipc"],
    })
    if (alive.size === 0) process.off("exit", endAll).once("exit", endAll)
    alive.add(child)
    child.unref()
    child.channel?.unref()
    try {
      writeFileSync(`/proc/${String(child.pid)}/oom_score_adj`, "1000")
    } catch {}
    const seat: Seat = { child, ready: false }
    const looking = setInterval(() => this.look(seat), lookMs)
    looking.unref()
    child.on("message", (message: FromSvgChild) => {
      const { running } = seat
      if (!this.seats.has(seat) || running === undefined) return
      if ("ready" in message) {
        seat.ready = true
        this.begin(seat, running)
      } else if (message.id !== running.id) return
      else if ("slowest" in message) running.slowest = message.slowest
      else this.finish(seat, running, message.answer)
    })
    child.on("error", () => this.stop(seat, "lost"))
    child.on("exit", (_code, signal) => {
      clearInterval(looking)
      alive.delete(child)
      this.stop(seat, signal === "SIGABRT" || signal === "SIGKILL" ? "memory" : "lost")
    })
    this.seats.add(seat)
    return seat
  }
}

const shared = new SvgPool()

export async function convertedAway(
  at: Refuser,
  account: string,
  job: SvgJob,
  pool: SvgPool = shared,
): Promise<SvgPicture> {
  const done = await pool.convert(account, job)
  unlessAnswered()
  if ("made" in done) return done.made
  if ("refused" in done) return at.refuse(done.refused.code, done.refused.note, done.refused.field)
  const why = "halted" in done ? done.halted : "lost"
  if (why === "busy")
    return at.refuse(
      "limit",
      "The server is working on other drawings, so this one was not started. Send the same call again in a few seconds.",
    )
  if (why === "lost" || why === "over")
    return at.refuse(
      "limit",
      "The server could not work this drawing out. Send the same call again, and if it fails again, split the drawing into parts.",
    )
  const slowest = "slowest" in done && done.slowest !== undefined ? ` Its slowest part so far was ${done.slowest}.` : ""
  const past =
    why === "time" ? `more than ${String(svgLimits.ms / 1000)} seconds` : `more than ${String(svgLimits.memoryMb)} MB`
  return at.refuse(
    "limit",
    `It takes ${past} to work out, so it was stopped.${slowest} Draw it with fewer points, clips and repeats, or split it into parts and draw each on its own.`,
  )
}
