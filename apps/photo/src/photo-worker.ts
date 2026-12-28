import { type ChildProcess, fork } from "node:child_process"
import { writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { modelOf, type ChildSetup, type FilmAsk, type ModelName, type PhotoAsk, type PhotoDone } from "./photo-wire.ts"

type WorkerOptions = {
  readonly models: string
  readonly threads: number
  readonly idleMs: number
  readonly jobMs: number
  readonly file?: URL
  readonly allowed?: readonly string[]
}

type Job = { readonly ask: PhotoAsk | FilmAsk; readonly settle: (done: PhotoDone) => void }

const isSpare = (ask: Job["ask"]) => ask.op === "split" && ask.spare === true

const childFile = new URL(import.meta.url.endsWith(".ts") ? "./photo-child.ts" : "./photo-child.js", import.meta.url)
const appFolder = fileURLToPath(new URL("../../../", import.meta.url))

const endAll = (child: ChildProcess): void => {
  try {
    if (child.pid !== undefined) process.kill(-child.pid, "SIGKILL")
  } catch {
    return
  } finally {
    child.kill("SIGKILL")
  }
}

const firstToEnd = (pid: number | undefined): void => {
  try {
    writeFileSync(`/proc/${String(pid)}/oom_score_adj`, "1000")
  } catch {
    return
  }
}

export class PhotoWorker {
  private child: { readonly process: ChildProcess; readonly model: ModelName; readonly gone: Promise<void> } | undefined
  private current: Job | undefined
  private deadline: NodeJS.Timeout | undefined
  private idle: NodeJS.Timeout | undefined
  private readonly waiting: Job[] = []
  private readonly options: WorkerOptions

  constructor(options: WorkerOptions) {
    this.options = options
  }

  ask(ask: PhotoAsk | FilmAsk, signal: AbortSignal): Promise<PhotoDone> {
    return new Promise((resolve) => {
      if (signal.aborted) {
        resolve({ failed: "asker left" })
        return
      }
      if (this.current !== undefined && isSpare(ask)) {
        resolve({ failed: "no spare time" })
        return
      }
      const left = () => {
        const place = this.waiting.indexOf(job)
        if (place !== -1) {
          this.waiting.splice(place, 1)
          job.settle({ failed: "asker left" })
        } else if (this.current === job) this.abandon("asker left")
      }
      const job: Job = {
        ask,
        settle: (done) => {
          signal.removeEventListener("abort", left)
          resolve(done)
        },
      }
      signal.addEventListener("abort", left, { once: true })
      this.waiting.push(job)
      if (this.current === undefined) void this.next()
      else if (isSpare(this.current.ask)) this.abandon("no spare time")
    })
  }

  async stop(): Promise<void> {
    clearTimeout(this.idle)
    const child = this.child
    this.child = undefined
    if (child !== undefined) endAll(child.process)
    await child?.gone
  }

  private abandon(reason: string): void {
    if (this.child !== undefined) endAll(this.child.process)
    this.finish({ failed: reason })
  }

  private finish(done: PhotoDone): void {
    const job = this.current
    if (job === undefined) return
    clearTimeout(this.deadline)
    this.current = undefined
    job.settle(done)
    void this.next()
  }

  private async next(): Promise<void> {
    clearTimeout(this.idle)
    const job = this.waiting.shift()
    if (job === undefined) {
      this.idle = setTimeout(() => void this.stop(), this.options.idleMs)
      this.idle.unref()
      return
    }
    this.current = job
    const model = modelOf(job.ask)
    if (this.child !== undefined && (this.child.model !== model || this.child.process.killed)) await this.stop()
    if (this.current !== job) return
    const child = (this.child ??= this.start(model))
    this.deadline = setTimeout(() => this.abandon("took too long"), this.options.jobMs)
    child.process.send(job.ask, (error) => {
      if (error !== null && this.current === job) this.finish({ failed: "child did not start" })
    })
  }

  private start(model: ModelName): NonNullable<typeof this.child> {
    const { models, threads, file = childFile, allowed = [] } = this.options
    const setup: ChildSetup = { model, models, threads }
    const started = fork(fileURLToPath(file), [JSON.stringify(setup)], {
      execArgv: [
        "--permission",
        `--allow-fs-read=${appFolder}`,
        `--allow-fs-read=${models}`,
        ...allowed,
        "--allow-addons",
        "--expose-gc",
        "--disable-warning=PERM0001",
        "--disable-warning=PERM0002",
      ],
      env: { ORT_DISABLE_TELEMETRY: "1" },
      detached: true,
      serialization: "advanced",
      stdio: ["ignore", "ignore", "inherit", "ipc"],
    })
    firstToEnd(started.pid)
    const gone = new Promise<void>((resolve) => {
      const lost = () => {
        endAll(started)
        resolve()
        if (this.child?.process !== started) return
        this.child = undefined
        this.finish({ failed: "child ended" })
      }
      started.once("error", lost)
      started.once("exit", lost)
    })
    started.on("message", (done: PhotoDone) => {
      if (this.child?.process !== started || started.killed) return
      if ("failed" in done) this.abandon(done.failed)
      else this.finish(done)
    })
    return { process: started, model, gone }
  }
}
