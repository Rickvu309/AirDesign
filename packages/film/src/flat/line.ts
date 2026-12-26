import { feelAt } from "./feel.js"
import type { Ease } from "./shot.js"

type Stop<Value> = { readonly at: number; readonly value: Value; readonly feel: Ease }
export type Line<Value> = readonly Stop<Value>[]
export type Between<Value> = { readonly from: Value; readonly to: Value; readonly time: number }

export const usual: Ease = "soft"

export function between<Value>(line: Line<Value>, beat: number): Between<Value> | undefined {
  const after = line.findIndex(({ at }) => at > beat)
  if (after <= 0) {
    const held = after === 0 ? line[0] : line.at(-1)
    return held && { from: held.value, to: held.value, time: 1 }
  }
  const [from, to] = [line[after - 1]!, line[after]!]
  return { from: from.value, to: to.value, time: feelAt(to.feel, (beat - from.at) / (to.at - from.at)) }
}
