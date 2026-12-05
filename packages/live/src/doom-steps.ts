import type * as doom from "@airdesign/doom"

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
    const name = step.onces.length === 1 ? step.onces[0] : undefined
    const changed = name === undefined ? undefined : laid.get(name)
    return changed === undefined ? step : { ...step, ...changed }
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
