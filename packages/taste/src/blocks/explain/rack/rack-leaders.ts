import type { Point } from "../../../block-props.js"
import type { Child } from "../../../block-tree.js"
import { fixedFacts } from "../../../fixed-facts.js"
import type { Kit } from "../../../parts/define-part.js"
import { type Box, placed } from "../../../families/services/axis-cells.js"

export type Leader = { readonly key: string; readonly from: number; readonly to: number }
type Gutter = { readonly start: number; readonly end: number; readonly margin: number; readonly weight: number }

const across: Point[] = [
  [0, fixedFacts.half],
  [1, fixedFacts.half],
]
const down: Point[] = [
  [fixedFacts.half, 0],
  [fixedFacts.half, 1],
]

export function laneOf(leaders: readonly Leader[], gutter: Gutter): readonly number[] {
  const lower = leaders.filter(({ from, to }) => to > from)
  const upper = leaders.filter(({ from, to }) => to < from)
  const left = gutter.start + gutter.margin
  const room = gutter.end - gutter.margin - left
  const step = room / (Math.max(lower.length, upper.length) + 1)
  return leaders.map((leader) => {
    const falling = lower.indexOf(leader)
    if (falling !== -1) return left + (lower.length - falling) * step
    const rising = upper.indexOf(leader)
    return rising === -1 ? left : left + (rising + 1) * step
  })
}

export function leaderLines(kit: Kit, leaders: readonly Leader[], gutter: Gutter): readonly Child[] {
  const lanes = laneOf(leaders, gutter)
  const { weight } = gutter
  const segment = (name: string, points: readonly Point[], box: Box) =>
    placed(kit, "line", { name, points, emphasis: "muted" }, box)
  const flat = (name: string, from: number, to: number, y: number) =>
    segment(name, across, { x: from, y: y - weight / 2, w: to - from, h: weight })
  return leaders.flatMap(({ key, from, to }, at) => {
    if (Math.abs(to - from) < weight) return [flat(`Leader: ${key}`, gutter.start, gutter.end, from)]
    const lane = lanes[at]!
    return [
      flat(`Leader: ${key}`, gutter.start, lane + weight / 2, from),
      segment(`Leader turn: ${key}`, down, {
        x: lane - weight / 2,
        y: Math.min(from, to) - weight / 2,
        w: weight,
        h: Math.abs(to - from) + weight,
      }),
      flat(`Leader end: ${key}`, lane - weight / 2, gutter.end, to),
    ]
  })
}
