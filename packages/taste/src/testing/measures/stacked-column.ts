import type { Layer } from "../layers.js"
import { median, spanOf } from "./marks.js"

const percent = 100

const stacksOf = (layers: readonly Layer[]) => {
  const stacks = new Map<string, Layer["box"][]>()
  for (const { name, box } of layers) {
    const period = /^Segment ([0-9]+)\.[0-9]+$/.exec(name)?.[1]
    if (period !== undefined) stacks.set(period, [...(stacks.get(period) ?? []), box])
  }
  return [...stacks.values()]
    .map((boxes) => ({ x: spanOf(boxes, "x", "w"), y: spanOf(boxes, "y", "h") }))
    .toSorted((a, b) => a.x.from - b.x.from)
}

export const stackedColumn = {
  "stack-fill": (layers: readonly Layer[]) => {
    const stacks = stacksOf(layers)
    const pitches = stacks.slice(1).map((next, i) => next.x.from - stacks[i]!.x.from)
    return stacks.length < 2 ? [] : [((stacks[0]!.x.to - stacks[0]!.x.from) / median(pitches)) * percent]
  },
  "stack-aspect": (layers: readonly Layer[]) => {
    const stacks = stacksOf(layers)
    if (stacks.length === 0) return []
    const run = stacks.at(-1)!.x.to - stacks[0]!.x.from
    return [run / Math.max(...stacks.map(({ y }) => y.to - y.from))]
  },
}
