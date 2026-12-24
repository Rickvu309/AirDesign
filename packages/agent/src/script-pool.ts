import { availableParallelism } from "node:os"
import { extname } from "node:path"
import { fileURLToPath } from "node:url"
import { MessageChannel, Worker } from "node:worker_threads"

import { resultChars, scriptLimits } from "./budget.js"
import { untilAnswered } from "./hand-back.js"
import { standInMark } from "./stand-in.js"
import type { FromScript, OpReply, ScriptJob, ScriptStart } from "./script-worker.js"

export type ScriptEnd =
  | { readonly ok: true; readonly result: unknown; readonly logs: readonly string[] }
  | {
      readonly ok: false
      readonly stop: "threw" | "time" | "crash" | "busy"
      readonly name?: string
      readonly message?: string
      readonly line?: number
      readonly working?: string
      readonly slowest?: string
      readonly logs: readonly string[]
    }

export type OpAnswer =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: true; readonly standIn: true }
  | { readonly ok: false; readonly message: string }
export type Operation = (verb: string, fields: unknown) => Promise<OpAnswer>

type Run = {
  readonly account: string
  readonly script: string
  readonly hidden?: readonly string[]
  readonly operation: Operation
  readonly ms?: number
}
type Borrowed = Worker | "busy" | "crash"

const workerFile = new URL(`./script-worker${extname(fileURLToPath(import.meta.url))}`, import.meta.url)
const cores = availableParallelism()
const poolSize = Math.max(2, Math.min(4, cores - 1))
const accountShare = poolSize - 1
const accountQueue = 8
const spinMs = cores >= 4 ? 1 : 0
const accountsRemembered = 10_000

function replyOf(answer: OpAnswer): OpReply {
  if (!answer.ok || "standIn" in answer) return answer
  return typeof answer.value === "string" || answer.value === undefined
    ? { ok: true, value: answer.value }
    : { ok: true, json: JSON.stringify(answer.value) }
}

export function scriptPool(verbs: readonly string[]) {
  const idle: Worker[] = []
  const running = new Map<string, number>()
  const waiting = new Map<string, ((borrowed: Borrowed) => void)[]>()
  let held = 0

  function startWorker(): Worker {
    const worker = new Worker(workerFile)
    const start: ScriptStart = {
      verbs,
      standIn: standInMark,
      limits: {
        memory: scriptLimits.memory,
        stack: scriptLimits.stack,
        logs: scriptLimits.logs,
        chars: resultChars,
        spinMs,
      },
    }
    worker.postMessage(start)
    worker.unref()
    worker.once("exit", () => {
      const at = idle.indexOf(worker)
      if (at < 0) return
      idle.splice(at, 1)
    })
    return worker
  }

  const startedAt = new Map<string, number>()
  const waitedFrom = new Map<string, number>()
  let starts = 0

  const lastStart = (account: string): number =>
    startedAt.get(account) ?? (waitedFrom.get(account) ?? starts) - poolSize

  const runningOf = (account: string): number => running.get(account) ?? 0

  function next(): string | undefined {
    let chosen: string | undefined
    for (const account of waiting.keys()) {
      if (runningOf(account) >= accountShare) continue
      if (
        chosen === undefined ||
        runningOf(account) < runningOf(chosen) ||
        (runningOf(account) === runningOf(chosen) && lastStart(account) < lastStart(chosen))
      )
        chosen = account
    }
    return chosen
  }

  function started(account: string): void {
    startedAt.delete(account)
    startedAt.set(account, (starts += 1))
    if (startedAt.size > accountsRemembered) startedAt.delete(startedAt.keys().next().value!)
  }

  function wake(): void {
    while (held < poolSize) {
      const account = next()
      if (account === undefined) return
      const queue = waiting.get(account)!
      const take = queue.shift()!
      if (queue.length === 0) {
        waiting.delete(account)
        waitedFrom.delete(account)
      }
      let worker: Worker
      try {
        worker = idle.pop() ?? startWorker()
      } catch {
        take("crash")
        continue
      }
      held += 1
      running.set(account, runningOf(account) + 1)
      started(account)
      take(worker)
      return
    }
  }

  function borrow(account: string): Promise<Borrowed> {
    const queue = waiting.get(account)
    if (queue !== undefined && queue.length >= accountQueue) return Promise.resolve("busy")
    return new Promise((resolve) => {
      if (queue === undefined) {
        waiting.set(account, [resolve])
        waitedFrom.set(account, starts)
      } else queue.push(resolve)
      wake()
    })
  }

  async function run({ account, script, hidden = [], operation, ms = scriptLimits.ms }: Run): Promise<ScriptEnd> {
    const worker = await borrow(account)
    if (typeof worker === "string") return { ok: false, stop: worker, logs: [] }
    const { port1, port2 } = new MessageChannel()
    const flag = new Int32Array(new SharedArrayBuffer(4))
    const logs: string[] = []
    return new Promise((resolve) => {
      let settled = false
      const release = () => {
        held -= 1
        const left = runningOf(account) - 1
        if (left === 0) running.delete(account)
        else running.set(account, left)
        wake()
      }
      const finish = (end: ScriptEnd, keep: boolean) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        worker.off("error", crashed)
        worker.off("exit", crashed)
        port1.close()
        if (keep) {
          idle.push(worker)
          release()
        } else {
          void worker.terminate().then(release, release)
        }
        resolve(end)
      }
      const crashed = () => finish({ ok: false, stop: "crash", logs }, false)
      let working: string | undefined
      let slowest: string | undefined
      const timer = setTimeout(() => {
        const during = working === undefined ? {} : { working, ...(slowest === undefined ? {} : { slowest }) }
        finish({ ok: false, stop: "time", ...during, logs }, false)
      }, ms)
      worker.once("error", crashed)
      worker.once("exit", crashed)
      port1.on("message", (message: FromScript) => {
        if (message.kind === "log") {
          logs.push(message.text)
          return
        }
        if (message.kind === "done") {
          const { kind: _kind, ...end } = message
          finish(end.ok ? { ...end, logs } : { ...end, stop: "threw", logs }, true)
          return
        }
        working = message.verb
        slowest = undefined
        void untilAnswered(
          () => settled,
          () => operation(message.verb, message.json === undefined ? undefined : JSON.parse(message.json)),
          (part) => {
            slowest = part
          },
        )
          .catch((error: unknown): OpAnswer => ({ ok: false, message: `${message.verb} failed: ${String(error)}` }))
          .then((answer) => {
            if (settled) return
            working = undefined
            port1.postMessage(replyOf(answer))
            Atomics.store(flag, 0, 1)
            Atomics.notify(flag, 0)
          })
      })
      const job: ScriptJob = { script, hidden, port: port2, flag }
      try {
        worker.postMessage(job, [port2])
      } catch {
        port2.close()
        crashed()
      }
    })
  }

  return { run }
}

export type ScriptPool = ReturnType<typeof scriptPool>
