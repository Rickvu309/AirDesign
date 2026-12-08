import type { Doom } from "../model/doom.js"
import { descendantsOf, propOf } from "../model/doom-walk.js"
import type { NodeId } from "../model/ids.js"
import { placeArrowheads, type PlacedArrowhead } from "../layout/layout-arrowheads.js"
import { routeAxisAt, strokeRoute, type StrokeRoute } from "../layout/layout-line-crossing.js"
import type { Rect } from "../model/geometry.js"
import { mapRect, type Spin, turn } from "./layout-spins.js"
import { routeSpots } from "../layout/line-ends.js"
import type { Point, Resolved } from "../model/resolved.js"
import { strokeDash } from "../model/stroke-dash.js"

export type LineLabel = { readonly box: Rect; readonly axis: ReturnType<typeof routeAxisAt> }

export type LayoutStroke = {
  readonly id: NodeId
  readonly code: "line-crosses-text" | "rule-crosses-text"
  readonly route: StrokeRoute | null
  readonly heads?: readonly PlacedArrowhead[]
  readonly attached: ReadonlySet<NodeId>
  readonly under: number
}

function linePoint(node: Resolved, box: Rect, chain: readonly Spin[]): (point: Point) => Point {
  return ({ x, y }) =>
    chain.reduceRight((at, spin) => turn(at.x, at.y, spin), {
      x: box.x + (node.box.flipH ? box.w - x : x),
      y: box.y + (node.box.flipV ? box.h - y : y),
    })
}

export function lineLabel(node: Resolved, box: Rect, chain: readonly Spin[]): LineLabel | null {
  const { geometry } = node
  if (geometry?.kind !== "line" || geometry.label === undefined) return null
  const { x, y, w, h } = geometry.label
  const plate = mapRect(chain, { x: box.x + x, y: box.y + y, w, h })
  const center = { x: plate.x + plate.w / 2, y: plate.y + plate.h / 2 }
  const axis =
    geometry.route === "curve" ? undefined : routeAxisAt(geometry.points.map(linePoint(node, box, chain)), center)
  return { box: plate, axis }
}

export function connectorStroke(
  doom: Doom,
  id: NodeId,
  node: Resolved,
  box: Rect,
  chain: readonly Spin[],
  under: number,
): LayoutStroke | null {
  const { geometry, stroke, strokes } = node
  if (geometry?.kind !== "line" || stroke === null || stroke.weight <= 0) return null
  if (stroke.sides !== undefined && strokes[0]?.kind === "solid") return null
  const toSlide = linePoint(node, box, chain)
  const heads = placeArrowheads(geometry, stroke.weight, toSlide)
  const route = strokes.some((paint) => paint.opacity > 0)
    ? strokeRoute(
        routeSpots(geometry.points, geometry.route === "curve").map(toSlide),
        stroke.weight / 2,
        strokeDash(stroke),
      )
    : null
  if (route === null && heads.length === 0) return null
  const stored = propOf(doom.nodes.get(id), "geometry")
  const attached = new Set<NodeId>()
  if (stored?.kind === "line")
    for (const end of [stored.start, stored.end])
      if ("node" in end) {
        attached.add(end.node)
        for (const layer of descendantsOf(doom, end.node)) attached.add(layer.id)
      }
  return { id, code: "line-crosses-text", route, heads, attached, under }
}
