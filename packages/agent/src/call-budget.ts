import { AsyncLocalStorage } from "node:async_hooks"
import { callBudgetsFrom, CallBudgetError } from "@airdesign/taste"

import { callDrawing } from "./budget.js"
import { unlessAnswered } from "./hand-back.js"
import { threadMs } from "./thread-ms.js"

type Limits = { readonly stretchMs: number; readonly callMs: number }
type Call = {
  readonly limits: Limits
  readonly cpu: () => number
  used: number
  stretch: number
  open: boolean
  depth: number
  since: number
  refused: boolean
}

const calls = new AsyncLocalStorage<Call>()

const callRefusal =
  "Drawing its blocks would hold the shared server too long, so name fewer targets or make a smaller change and send the rest in another call."

function building(call: Call): void {
  call.depth += 1
  if (call.depth > 1) return
  if (!call.open) {
    call.open = true
    call.stretch = 0
    setImmediate(() => {
      call.open = false
    })
  }
  if (call.refused || call.stretch >= call.limits.stretchMs || call.used >= call.limits.callMs) {
    call.depth -= 1
    call.refused = true
    throw new CallBudgetError(callRefusal)
  }
  call.since = call.cpu()
}

function built(call: Call): void {
  call.depth -= 1
  if (call.depth > 0) return
  const spent = call.cpu() - call.since
  call.used += spent
  call.stretch += spent
}

callBudgetsFrom(() => {
  const call = calls.getStore()
  return call === undefined ? undefined : { building: () => building(call), built: () => built(call) }
})

export const budgeted = <T>(work: () => T, limits: Limits = callDrawing, cpu: () => number = threadMs): T =>
  calls.run({ limits, cpu, used: 0, stretch: 0, open: false, depth: 0, since: 0, refused: false }, work)

export function charged<T>(work: () => T): T {
  const call = calls.getStore()
  if (call === undefined) return work()
  building(call)
  try {
    return work()
  } finally {
    built(call)
  }
}

export function spentAway(ms: number): void {
  const call = calls.getStore()
  if (call !== undefined) call.used += ms
}

export class CallRefused extends Error {}

export function unlessRefused(): void {
  if (calls.getStore()?.refused === true) throw new CallRefused(callRefusal)
}

const longStretch = 100

let owed: Promise<unknown> = Promise.resolve()

export async function owedRest(): Promise<void> {
  for (;;) {
    const waited = owed
    await waited
    await new Promise<void>((resolve) => setImmediate(resolve))
    if (owed === waited) return
  }
}

export async function handBackIfDrawn(): Promise<void> {
  unlessAnswered()
  const call = calls.getStore()
  if (call?.open !== true || call.stretch <= 0) return
  const drew = call.stretch
  const rest = new Promise<void>((resolve) => (drew < longStretch ? setImmediate(resolve) : setTimeout(resolve, drew)))
  if (drew >= longStretch) owed = Promise.all([owed, rest])
  await rest
  await owedRest()
  unlessAnswered()
}
