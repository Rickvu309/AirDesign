import { arrowLabelClearance, type PlacedArrowhead } from "./layout-arrowheads.js"
import { strokeRoute, windowOn } from "./layout-line-crossing.js"
import { plateOf, shareAlong } from "./line-label.js"
import type { Point } from "./resolved.js"

export function clearLabel(
  words: { readonly w: number; readonly h: number },
  preferred: Point,
  points: readonly Point[],
  heads: readonly PlacedArrowhead[],
): Point {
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
  let best = { distance: Infinity, at: preferred }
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
