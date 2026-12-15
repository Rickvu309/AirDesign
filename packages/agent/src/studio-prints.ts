import { AsyncLocalStorage } from "node:async_hooks"
import { availableParallelism } from "node:os"
import { extname } from "node:path"
import { fileURLToPath } from "node:url"
import { Worker } from "node:worker_threads"
import { shelvedMeshes, studioPrints } from "@airdesign/taste"

import { spentAway } from "./call-budget.js"
import type { PrintAnswer, PrintAsk } from "./studio-print-worker.js"

const workerFile = new URL(`./studio-print-worker${extname(fileURLToPath(import.meta.url))}`, import.meta.url)

export const studioPool = {
  size: Math.max(1, Math.min(4, Math.floor(availableParallelism() / 2))),
  deadlineMs: 30_000,
  idleMs: 60_000,
} as const

type Printed = ReturnType<typeof studioPrints.printed>
type Job = { readonly key: string; readonly settle: (answer: PrintAnswer | undefined) => void }
type Running = { readonly job: Job; readonly deadline: NodeJS.Timeout }

const lanes = new Map<string, Job[]>()
const idle: Worker[] = []
const running = new Map<Worker, Running>()
const resting = new Map<Worker, NodeJS.Timeout>()
const asked = new Map<string, Promise<PrintAnswer | undefined>>()
let workers = 0

function nextJob(): Job | undefined {
  const first = lanes.entries().next()
  if (first.done === true) return undefined
  const [lane, jobs] = first.value
  const job = jobs.shift()
  lanes.delete(lane)
  if (jobs.length > 0) lanes.set(lane, jobs)
  return job
}

function finished(worker: Worker, answer: PrintAnswer | undefined): void {
  const run = running.get(worker)
  if (run === undefined) return
  clearTimeout(run.deadline)
  running.delete(worker)
  run.job.settle(answer)
}

function started(): Worker {
  const made = new Worker(workerFile)
  workers += 1
  let gone = false
  made.on("message", (answer: PrintAnswer) => {
    if (!running.has(made)) return
    finished(made, answer)
    made.unref()
    idle.push(made)
    const rest = setTimeout(() => void made.terminate(), studioPool.idleMs)
    rest.unref()
    resting.set(made, rest)
    pump()
  })
  const lost = () => {
    if (gone) return
    gone = true
    workers -= 1
    const spot = idle.indexOf(made)
    if (spot >= 0) idle.splice(spot, 1)
    clearTimeout(resting.get(made))
    resting.delete(made)
    finished(made, undefined)
    pump()
  }
  made.on("error", lost)
  made.on("exit", lost)
  return made
}

function pump(): void {
  while (lanes.size > 0) {
    let worker = idle.pop()
    if (worker === undefined && workers < studioPool.size)
      try {
        worker = started()
      } catch {
        nextJob()!.settle(undefined)
        continue
      }
    if (worker === undefined) return
    clearTimeout(resting.get(worker))
    resting.delete(worker)
    const job = nextJob()!
    worker.ref()
    const deadline = setTimeout(() => {
      finished(worker, undefined)
      void worker.terminate()
    }, studioPool.deadlineMs)
    deadline.unref()
    running.set(worker, { job, deadline })
    const ask: PrintAsk = { key: job.key, meshes: shelvedMeshes(job.key) }
    worker.postMessage(ask)
  }
}

function printedAway(lane: string, key: string): Promise<PrintAnswer | undefined> {
  const known = asked.get(key)
  if (known !== undefined) return known
  const made = new Promise<PrintAnswer | undefined>((settle) => {
    lanes.set(lane, [...(lanes.get(lane) ?? []), { key, settle }])
    pump()
  })
  asked.set(key, made)
  void made.then(() => asked.delete(key))
  return made
}

type Prints = { readonly lane: string; readonly held: Map<string, Printed>; readonly failed: Set<string> }
type Here = { readonly prints: Prints; readonly open: () => boolean; readonly missed: Set<string> }

const here = new AsyncLocalStorage<Here>()

studioPrints.awayFrom(() => {
  const at = here.getStore()
  if (at === undefined) return undefined
  return {
    held: (key) => at.prints.held.get(key),
    hold: (key, view) => at.prints.held.set(key, view),
    away: (key) => {
      if (at.prints.failed.has(key) || !at.open()) return false
      at.missed.add(key)
      return true
    },
  }
})

export const printsOf = (lane: string): Prints => ({ lane, held: new Map(), failed: new Set() })

async function warmed(prints: Prints, missed: ReadonlySet<string>): Promise<void> {
  const answers = await Promise.all([...missed].map((key) => printedAway(prints.lane, key)))
  answers.forEach((answer, at) => {
    const key = [...missed][at]!
    if (answer?.print === undefined) prints.failed.add(key)
    else prints.held.set(key, answer.print as Printed)
    spentAway(answer?.ms ?? 0)
  })
}

export async function printsAway<T>(
  work: () => T | Promise<T>,
  given: Prints | string,
  open: () => boolean = () => true,
): Promise<T> {
  const prints = here.getStore()?.prints ?? (typeof given === "string" ? printsOf(given) : given)
  for (;;) {
    const at: Here = { prints, open, missed: new Set() }
    try {
      const value = await here.run(at, work)
      if (at.missed.size === 0) return value
    } catch (error) {
      if (at.missed.size === 0) throw error
    }
    await warmed(prints, at.missed)
  }
}

export function printsAwayNow<T>(
  work: () => T,
  prints: Prints,
): { readonly value: T } | { readonly error: unknown } | { readonly warm: Promise<void> } {
  const at: Here = { prints, open: () => true, missed: new Set() }
  try {
    const value = here.run(at, work)
    if (at.missed.size === 0) return { value }
  } catch (error) {
    if (at.missed.size === 0) return { error }
  }
  return { warm: warmed(prints, at.missed) }
}
