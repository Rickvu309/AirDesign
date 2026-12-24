import type { Rect, Resolved, ResolvedPaint } from "../model/index.js"
import type { Backing, Bend, View } from "./layout-contrast.js"
import { bottom, clipped, contains, right } from "./layout-rects.js"

export const everywhere: View = { area: null, square: true }

export const viewThrough = ({ area, square }: View, frame: Rect, plain: boolean): View => ({
  area: area === null ? frame : clipped(area, frame),
  square: square && plain,
})

export const shownOf = (areas: readonly Rect[], { area: view }: View): readonly Rect[] =>
  view === null ? areas : areas.map((area) => clipped(area, view)).filter(({ w, h }) => w > 0 && h > 0)

export const solid = (paints: readonly ResolvedPaint[], alpha: number) =>
  alpha >= 1 && paints.some((paint) => paint.kind === "solid" && paint.opacity >= 1)

export const blurred = ({ effects }: Resolved) =>
  effects.some((effect) => effect.kind === "layerBlur" && effect.radius > 0)

export const squared = ({ radius }: Resolved) => radius.every((corner) => corner === 0)

export function bendOf(node: Resolved, area: Rect, upright: boolean): Bend | null {
  if (!upright || blurred(node)) return null
  if (node.geometry?.kind === "ellipse") return { x: area.w / 2, y: area.h / 2 }
  if (node.geometry !== null && node.geometry.kind !== "rect") return null
  const largest = Math.max(...node.radius)
  const reach = node.radius.every((corner) => corner === largest) ? 0.5 : 1
  const corner = Math.min(largest, area.w * reach, area.h * reach)
  return { x: corner, y: corner }
}

const past = (low: number, high: number, corner: number, at: number) =>
  corner <= 0 ? 0 : Math.max(0, corner - Math.min(at - low, high - at)) / corner

const bendHolds = (area: Rect, bend: Bend, inner: Rect) =>
  [inner.x, right(inner)].every((x) =>
    [inner.y, bottom(inner)].every(
      (y) => past(area.x, right(area), bend.x, x) ** 2 + past(area.y, bottom(area), bend.y, y) ** 2 <= 1,
    ),
  )

export const hides = ({ area, bend, paints, alpha, view }: Backing, words: Rect) =>
  bend !== null &&
  view.square &&
  solid(paints, alpha) &&
  contains(area, words) &&
  (view.area === null || contains(view.area, words)) &&
  bendHolds(area, bend, words)
