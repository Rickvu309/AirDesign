import type { Doom } from "../model/index.js"
import { propOf } from "../model/index.js"
import type { NodeId } from "../model/index.js"
import { routeDistance, routeSpots } from "../layout/index.js"
import { spotAlong } from "../layout/index.js"
import type { Measure } from "../layout/index.js"
import { resolveSlide } from "../layout/index.js"
import type { Point, Resolved } from "../model/index.js"

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

type PlacedLabel = {
  readonly line: NodeId
  readonly plate: Rect
  readonly center: Point
  readonly offRoute: number
  readonly offShare: number
}

type LabelMeasure = {
  readonly labels: readonly PlacedLabel[]
  readonly overCards: readonly { readonly line: NodeId; readonly card: NodeId }[]
  readonly overLabels: readonly { readonly line: NodeId; readonly with: NodeId }[]
}

const meets = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

function labelOf(doom: Doom, node: Resolved): PlacedLabel | null {
  const { geometry, box } = node
  if (geometry?.kind !== "line" || geometry.label === undefined) return null
  const curved = geometry.route === "curve"
  const spots = routeSpots(
    geometry.points.map(({ x, y }) => ({ x: x + box.x, y: y + box.y })),
    curved,
    node.radius[0],
  )
  const plate = { ...geometry.label, x: geometry.label.x + box.x, y: geometry.label.y + box.y }
  const center = { x: plate.x + plate.w / 2, y: plate.y + plate.h / 2 }
  const stored = propOf(doom.nodes.get(node.id as NodeId), "geometry")
  const share = spotAlong(spots, stored?.kind === "line" ? (stored.labelAt ?? 0.5) : 0.5)
  return {
    line: node.id as NodeId,
    plate,
    center,
    offRoute: routeDistance(spots, false, center),
    offShare: Math.hypot(center.x - share.x, center.y - share.y),
  }
}

export function measureLabels(doom: Doom, slide: NodeId, measure: Measure): LabelMeasure {
  const tops = resolveSlide(doom, slide, measure)
  const labels = tops.flatMap((node) => labelOf(doom, node) ?? [])
  const cards = tops.filter((node) => node.type === "frame")
  const overCards = labels.flatMap(({ line, plate }) =>
    cards.filter((card) => meets(plate, card.box)).map((card) => ({ line, card: card.id as NodeId })),
  )
  const overLabels = labels.flatMap((one, at) =>
    labels.slice(at + 1).flatMap((two) => (meets(one.plate, two.plate) ? [{ line: one.line, with: two.line }] : [])),
  )
  return { labels, overCards, overLabels }
}
