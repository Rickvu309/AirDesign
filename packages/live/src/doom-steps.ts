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
  return steps.map((step) => {
    const changed = step.onces[0] === undefined ? undefined : laid.get(step.onces[0])
    if (changed === undefined) return step
    return step.onces.length === 1 ? { ...step, ...changed } : { ...step, before: changed.before }
  })
}

export function keepRecentSteps(steps: Step[], since: number): void {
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
