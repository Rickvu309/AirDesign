import { AsyncLocalStorage } from "node:async_hooks"
import { callBudgetsFrom, CallBudgetError } from "@airdesign/taste"

import { callDrawing } from "./budget.js"

type Limits = { readonly stretchMs: number; readonly callMs: number }
type Call = {
  readonly limits: Limits
  used: number
  stretch: number
  open: boolean
  depth: number
  since: number
  refused: boolean
}

const calls = new AsyncLocalStorage<Call>()

const threadMs = () => {
  const { user, system } = process.threadCpuUsage()
  return (user + system) / 1000
}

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
  call.since = threadMs()
}

function built(call: Call): void {
  call.depth -= 1
  if (call.depth > 0) return
  const spent = threadMs() - call.since
  call.used += spent
  call.stretch += spent
}

callBudgetsFrom(() => {
  const call = calls.getStore()
  return call === undefined ? undefined : { building: () => building(call), built: () => built(call) }
})

export const budgeted = <T>(work: () => T, limits: Limits = callDrawing): T =>
  calls.run({ limits, used: 0, stretch: 0, open: false, depth: 0, since: 0, refused: false }, work)

export class CallRefused extends Error {}

export function unlessRefused(): void {
  if (calls.getStore()?.refused === true) throw new CallRefused(callRefusal)
}

export async function handBackIfDrawn(): Promise<void> {
  const call = calls.getStore()
  if (call?.open === true && call.stretch > 0) await new Promise<void>((resolve) => setImmediate(resolve))
}
