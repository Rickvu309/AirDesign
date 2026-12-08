import { arrowLabelClearance, type PlacedArrowhead } from "./layout-arrowheads.js"
import { strokeRoute, windowOn } from "./layout-line-crossing.js"
import type { Rect } from "../model/geometry.js"
import { plateOf, shareAlong } from "./line-label.js"
import type { Point } from "../model/resolved.js"

const boxLabelClearance = 8
const solid = () => true

export function rectAround(points: readonly Point[]): Rect {
  const xs = points.map(({ x }) => x)
  const ys = points.map(({ y }) => y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

export const meets = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

const grown = ({ x, y, w, h }: Rect, by: number): PlacedArrowhead => ({
  box: { x: x - by, y: y - by, w: w + 2 * by, h: h + 2 * by },
  overlaps: solid,
})

function nearestClear(
  words: { readonly w: number; readonly h: number },
  preferred: Point,
  points: readonly Point[],
  heads: readonly PlacedArrowhead[],
): Point | null {
  const { w, h } = plateOf(words, preferred)
  const clear = (at: Point) => {
    const x = at.x - w / 2 - arrowLabelClearance
    const y = at.y - h / 2 - arrowLabelClearance
    const room = { x, y, w: w + 2 * arrowLabelClearance, h: h + 2 * arrowLabelClearance }
    return !heads.some(
      ({ box, overlaps }) =>
        box.x + box.w > x && box.x < x + room.w && box.y + box.h > y && box.y < y + room.h && overlaps(room),
    )
  }
  if (clear(preferred)) return preferred

  const { segments } = strokeRoute(points, 0, [])
  const total = segments.reduce((sum, { length }) => sum + length, 0)
  const wanted = total * shareAlong(points, preferred)
  const choices = heads.map(({ box }) => ({
    x: box.x - w / 2 - arrowLabelClearance,
    y: box.y - h / 2 - arrowLabelClearance,
    w: box.w + w + 2 * arrowLabelClearance,
    h: box.h + h + 2 * arrowLabelClearance,
  }))
  let best: { distance: number; at: Point | null } = { distance: Infinity, at: null }
  for (const { from, to, offset, length } of segments) {
    const dx = to.x - from.x
    const dy = to.y - from.y
    const inset = Math.min(w / (2 * Math.abs(dx)), h / (2 * Math.abs(dy)))
    const start = offset === 0 ? inset : 0
    const end = offset + length === total ? 1 - inset : 1
    const desired = Math.min(end, Math.max(start, (wanted - offset) / length))
    const candidates = [desired, start, end]
    for (const box of choices) {
      const span = windowOn(from, to, box)
      if (span !== null) candidates.push(span[0] - 1e-7 / length, span[1] + 1e-7 / length)
    }
    for (const share of candidates) {
      const distance = Math.abs(offset + share * length - wanted)
      if (share < start || share > end || distance >= best.distance) continue
      const at = { x: from.x + share * dx, y: from.y + share * dy }
      if (clear(at)) best = { distance, at }
    }
  }
  return best.at
}

export function clearLabel(
  words: { readonly w: number; readonly h: number },
  preferred: Point,
  points: readonly Point[],
  arrowheads: readonly PlacedArrowhead[],
  boxes: readonly Rect[] = [],
  bars: () => readonly PlacedArrowhead[] = () => [],
): Point {
  const kept = nearestClear(words, preferred, points, arrowheads) ?? preferred
  const plate = plateOf(words, kept)
  if (!boxes.some((box) => meets(box, plate))) return kept
  const reach = grown(rectAround(points), Math.max(plate.w, plate.h) / 2 + boxLabelClearance).box
  const near = (box: Rect) => meets(box, reach)
  const crossed = [...arrowheads, ...bars()].filter(({ box }) => near(box))
  const close = boxes.filter(near)
  const roomy = [...crossed, ...close.map((box) => grown(box, boxLabelClearance - arrowLabelClearance))]
  const snug = [...crossed, ...close.map((box) => grown(box, 0))]
  return nearestClear(words, preferred, points, roomy) ?? nearestClear(words, preferred, points, snug) ?? kept
}
