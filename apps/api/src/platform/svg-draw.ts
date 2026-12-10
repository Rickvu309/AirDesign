import { type ChildProcess, fork } from "node:child_process"
import { realpathSync } from "node:fs"
import { extname } from "node:path"
import { fileURLToPath } from "node:url"

export type SvgAsk = {
  readonly bytes: Uint8Array
  readonly density: number
  readonly width: number
  readonly height: number
  readonly fit: "fill" | "inside"
}

export type Drawn = { readonly rgba: Uint8Array; readonly width: number; readonly height: number }

export type SvgDrawn = { readonly id: number } & (Drawn | { readonly failed: true })

export const svgLimits = { ms: 3_000, memoryMb: 512, waiting: 16, idleMs: 60_000 } as const

const ownFile = fileURLToPath(import.meta.url)
const childFile = fileURLToPath(new URL(`./svg-draw-child${extname(ownFile)}`, import.meta.url))
const sourceHooks = new URL("../source-hooks.ts", import.meta.url).href
const appFolder = fileURLToPath(new URL("../../../../", import.meta.url))

type Job = { readonly ask: SvgAsk; readonly settle: (drawn: Drawn | undefined) => void }

let child: ChildProcess | undefined
let current: { readonly id: number; readonly job: Job; readonly deadline: NodeJS.Timeout } | undefined
let idle: NodeJS.Timeout | undefined
let nextId = 0
const queue: Job[] = []

function stop(): void {
  child?.kill("SIGKILL")
  child = undefined
}

function finish(drawn: Drawn | undefined): void {
  if (current === undefined) return
  clearTimeout(current.deadline)
  const { job } = current
  current = undefined
  job.settle(drawn)
  pump()
}

function start(): ChildProcess {
  const started = fork(childFile, [String(svgLimits.memoryMb)], {
    execArgv: [
      ...(extname(ownFile) === ".ts" ? ["--import", sourceHooks] : []),
      "--permission",
      `--allow-fs-read=${appFolder}`,
      `--allow-fs-read=${realpathSync(appFolder)}`,
      "--allow-addons",
    ],
    env: {},
    serialization: "advanced",
    stdio: ["ignore", "ignore", "ignore", "ipc"],
  })
  started.unref()
  started.channel?.unref()
  started.on("message", (drawn: SvgDrawn) => {
    if (child === started && current?.id === drawn.id) finish("failed" in drawn ? undefined : drawn)
  })
  const lost = () => {
    if (child !== started) return
    child = undefined
    finish(undefined)
  }
  started.on("error", lost)
  started.on("exit", lost)
  return started
}

function pump(): void {
  if (current !== undefined) return
  clearTimeout(idle)
  const job = queue.shift()
  if (job === undefined) {
    idle = setTimeout(stop, svgLimits.idleMs)
    idle.unref()
    return
  }
  try {
    child ??= start()
  } catch {
    job.settle(undefined)
    pump()
    return
  }
  const id = nextId++
  const deadline = setTimeout(() => {
    stop()
    finish(undefined)
  }, svgLimits.ms)
  current = { id, job, deadline }
  child.send({ id, ...job.ask })
}

export function drawSvg(ask: SvgAsk): Promise<Drawn | undefined> {
  if (queue.length >= svgLimits.waiting) return Promise.resolve(undefined)
  return new Promise((settle) => {
    queue.push({ ask, settle })
    pump()
  })
}
