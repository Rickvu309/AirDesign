import * as doom from "@airdesign/doom"
import { writtenNodes } from "./open-ask.js"

export type Step = {
  readonly onces: readonly string[]
  readonly before: doom.Doom
  readonly writes: readonly doom.Write[]
  readonly key?: string
  readonly guarded?: true
  readonly run?: string
  readonly made: number
  readonly unread?: true
}

type Laid = Pick<Step, "before" | "writes">

export function forgetSteps(steps: readonly Step[], gone: readonly string[]): Step[] {
  const dropped = new Set(gone)
  return steps.flatMap((step) => {
    const onces = step.onces.filter((once) => !dropped.has(once))
    return onces.length === 0 ? [] : [{ ...step, onces }]
  })
}

export function relaySteps(steps: readonly Step[], laid: ReadonlyMap<string, Laid>): Step[] {
  return steps.flatMap((step) => {
    const changed = step.onces[0] === undefined ? undefined : laid.get(step.onces[0])
    if (changed === undefined) return [step]
    if (step.onces.length > 1) return [{ ...step, before: changed.before }]
    return changed.writes.length === 0 ? [] : [{ ...step, ...changed }]
  })
}

export const markUnread = (steps: readonly Step[], unlaid: (once: string | undefined) => boolean): Step[] =>
  steps.map((step) => (unlaid(step.onces[0]) ? { ...step, unread: true } : step))

export function topStep(
  from: Step[],
  now: doom.Doom,
  since: number,
): { readonly step: Step; readonly last: string; readonly at: doom.Rev } | "nothing" | "changed" {
  keepRecentSteps(from, since)
  const step = from.at(-1)
  const last = step?.onces.at(-1)
  if (step === undefined || last === undefined) return "nothing"
  const at = now.onces.get(last)
  if (at !== undefined && step.unread !== true) return { step, last, at }
  from.pop()
  return at === undefined ? "nothing" : "changed"
}

export type Newest = { readonly at: doom.Rev; readonly made: number; readonly run?: string }

export function newestStep(kind: "undo" | "redo", done: Step[], undone: Step[], now: doom.Doom): Newest | undefined {
  const steps = kind === "undo" ? done : undone
  const already = ({ run }: Step) => run !== undefined && now.runs.get(run)?.undone === (kind === "undo")
  while (steps.some((step, at) => at === steps.length - 1 && already(step))) steps.pop()
  const step = steps.at(-1)
  const last = step?.onces.at(-1)
  if (step === undefined || last === undefined) return undefined
  return { at: now.onces.get(last) ?? now.rev, made: step.made, ...(step.run === undefined ? {} : { run: step.run }) }
}

function keepRecentSteps(steps: Step[], since: number): void {
  const kept = steps.filter((step) => step.made >= since)
  steps.splice(0, steps.length, ...kept)
}

export function recordStep(steps: Step[], step: Step, canJoin: boolean) {
  const open = steps.at(-1)
  if (canJoin && step.key !== undefined && open?.guarded !== true && open?.key === step.key) {
    steps[steps.length - 1] = {
      ...open,
      onces: [...open.onces, ...step.onces],
      writes: [...open.writes, ...step.writes],
    }
  } else steps.push(step)
}

export function joinStep(steps: Step[], follows: string, made: Pick<Step, "writes"> & { readonly once: string }) {
  const at = steps.findLastIndex((step) => step.onces.includes(follows))
  const step = steps[at]
  if (step === undefined) return false
  steps[at] = { ...step, onces: [...step.onces, made.once], writes: [...step.writes, ...made.writes] }
  return true
}

export function heldBySteps(steps: readonly Step[]): Set<string> {
  const held = new Set<string>()
  for (const { before, writes } of steps)
    for (const node of writtenNodes(writes)) {
      let at: doom.NodeId | undefined = node as doom.NodeId
      for (let hops = 0; at !== undefined && hops <= before.nodes.size; hops += 1) {
        held.add(at)
        at = doom.parentOf(before.nodes.get(at))?.id
      }
    }
  return held
}
