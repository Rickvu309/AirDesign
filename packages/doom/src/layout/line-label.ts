import type { Node } from "../model/doom.js"
import { propOf } from "../model/doom-walk.js"
import type { Channel } from "../model/geometry.js"
import type { NodeId } from "../model/ids.js"
import type { Measure } from "./measure.js"
import type { Plate, Point, ResolvedText } from "../model/resolved.js"
import type { Text, TextStyleName } from "../model/text.js"
import type { Theme } from "../model/theme.js"

export const labelPad = 4
export const labelStyle: TextStyleName = "caption"

const lengthOf = (from: Point, to: Point) => Math.hypot(to.x - from.x, to.y - from.y)

export function spotAlong(spots: readonly Point[], share: number): Point {
  const total = spots.slice(1).reduce((sum, spot, at) => sum + lengthOf(spots[at]!, spot), 0)
  let left = total * share
  for (const [at, to] of spots.slice(1).entries()) {
    const from = spots[at]!
    const length = lengthOf(from, to)
    if (left <= length && length > 0)
      return { x: from.x + ((to.x - from.x) * left) / length, y: from.y + ((to.y - from.y) * left) / length }
    left -= length
  }
  return spots[spots.length - 1] ?? { x: 0, y: 0 }
}

export function shareAlong(spots: readonly Point[], spot: Point): number {
  const total = spots.slice(1).reduce((sum, each, at) => sum + lengthOf(spots[at]!, each), 0)
  let walked = 0
  let best = { gap: Infinity, share: 0.5 }
  for (const [at, to] of spots.slice(1).entries()) {
    const from = spots[at]!
    const length = lengthOf(from, to)
    const part =
      length === 0
        ? 0
        : Math.max(
            0,
            Math.min(1, ((spot.x - from.x) * (to.x - from.x) + (spot.y - from.y) * (to.y - from.y)) / length ** 2),
          )
    const near = { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part }
    const gap = lengthOf(near, spot)
    if (gap < best.gap) best = { gap, share: total === 0 ? 0.5 : (walked + part * length) / total }
    walked += length
  }
  return best.share
}

export function spotCrossing(spots: readonly Point[], guide: Channel): Point | undefined {
  const across = guide.axis === "x" ? "y" : "x"
  for (const [at, to] of spots.slice(1).entries()) {
    const from = spots[at]!
    if (from[across] !== to[across] || from[guide.axis] === to[guide.axis]) continue
    const low = Math.min(from[guide.axis], to[guide.axis])
    const high = Math.max(from[guide.axis], to[guide.axis])
    if (guide.at < low || guide.at > high) continue
    return guide.axis === "x" ? { x: guide.at, y: from.y } : { x: from.x, y: guide.at }
  }
  return undefined
}

type Size = { readonly w: number; readonly h: number }

export const plateSize = (words: Size): Size => ({ w: words.w + 2 * labelPad, h: words.h + 2 * labelPad })

export function platesOf(
  lines: readonly Node[],
  theme: Theme,
  measure: (text: Text, theme: Theme, width: null, fit: undefined, line: NodeId) => Size,
): ReadonlyMap<NodeId, Size> {
  return new Map(
    lines.flatMap((line) => {
      const text = propOf(line, "text")
      return text === undefined || text.chars === ""
        ? []
        : [[line.id, plateSize(measure(text, theme, null, undefined, line.id))] as const]
    }),
  )
}

export function plateOf(words: Size, at: Point): Plate {
  const { w, h } = plateSize(words)
  return { x: at.x - w / 2, y: at.y - h / 2, w, h }
}

export function labelText(text: Text, theme: Theme, plate: Plate, measure: Measure): ResolvedText {
  const { lines } = measure(text, theme, null)
  return {
    lines: lines.map((line) => ({
      ...line,
      x: line.x + plate.x + labelPad,
      y: line.y + plate.y + labelPad,
      ...(line.label === undefined ? {} : { label: { ...line.label, x: line.label.x + plate.x + labelPad } }),
    })),
  }
}
