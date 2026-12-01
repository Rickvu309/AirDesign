import { deckOf } from "./deck-of.js"
import type { NodeId } from "./ids.js"
import { childrenOf, parentOf } from "./doom-walk.js"
import { placeArrowheads, type PlacedArrowhead } from "./layout-arrowheads.js"
import { apply, artMatrix, boxMatrix, contentMatrix, identity, invert, multiply, type Matrix } from "./matrix.js"
import { lineRoute, routeSpots, type LineRoute } from "./line-ends.js"
import type { Measure } from "./measure.js"
import { scalePath } from "./path-scale.js"
import { textArea } from "./preset-geometry.js"
import type { StrokeStyle } from "./paint.js"
import type { PropName, Props } from "./props.js"
import { resolveEffects, resolvePaints, resolveRadius } from "./resolve-paint.js"
import { resolveText } from "./resolve-text.js"
import { labelText, plateOf } from "./line-label.js"
import { clearLabel } from "./place-line-label.js"
import type { Box, LayoutBox, Resolved, ResolvedGeometry, ResolvedPaint, ResolvedText } from "./resolved.js"
import type { Node, Doom } from "./doom.js"
import { solveLayout } from "./solve-layout.js"
import type { Theme } from "./theme.js"

type Context = {
  readonly doom: Doom
  readonly theme: Theme
  readonly measure: Measure
  readonly boxes: ReadonlyMap<NodeId, LayoutBox>
  readonly routes: Map<NodeId, LineRoute>
  readonly heads: (unturn: Matrix) => readonly PlacedArrowhead[]
}

const prop = <K extends PropName>(node: Node, key: K): Props[K] | undefined => (node as Partial<Props>)[key]
const plainStroke: StrokeStyle = { weight: 1, align: "inside", dash: "solid" }

type Drawn = { readonly geometry: ResolvedGeometry; readonly text: ResolvedText | null }

type Line = Extract<Props["geometry"], { kind: "line" }>

function routeOf(context: Context, node: Node, geometry: Line): LineRoute {
  const previous = context.routes.get(node.id)
  if (previous !== undefined) return previous
  const route = lineRoute(context.doom, context.boxes, parentOf(node)?.id, geometry, node.id)
  context.routes.set(node.id, route)
  return route
}

type HeadSource = {
  readonly points: LineRoute["points"]
  readonly arrows: Line["arrows"]
  readonly weight: number
  readonly matrix: Matrix
}

function headSources(context: Context, parent: NodeId, content: Matrix): HeadSource[] {
  return childrenOf(context.doom, parent).flatMap((node) => {
    const box = context.boxes.get(node.id)
    if (box === undefined || prop(node, "hidden") === true || prop(node, "opacity") === 0) return []
    const nested = headSources(context, node.id, contentMatrix(boxMatrix(content, box), box))
    const geometry = prop(node, "geometry")
    if (geometry?.kind !== "line" || geometry.arrows.every((arrow) => arrow === "none")) return nested
    const paints = resolvePaints(prop(node, "strokes"), context.theme)
    const stroke = prop(node, "stroke") ?? plainStroke
    if (paints.length === 0 || stroke.weight <= 0 || (stroke.sides !== undefined && paints[0]?.kind === "solid"))
      return nested
    const points = routeOf(context, node, geometry).points.map(({ x, y }) => ({ x: x - box.x, y: y - box.y }))
    return [{ points, arrows: geometry.arrows, weight: stroke.weight, matrix: artMatrix(content, box) }, ...nested]
  })
}

function labelSpot(
  context: Context,
  box: Box,
  parent: Matrix,
  curved: boolean,
  route: LineRoute,
  words: Pick<ReturnType<Measure>, "w" | "h">,
) {
  const local = ({ x, y }: LineRoute["label"]) => ({ x: x - box.x, y: y - box.y })
  const frame = boxMatrix(parent, box)
  const unturn = invert([frame[0], frame[1], frame[2], frame[3], 0, 0])
  const labelFrame = multiply(unturn, frame)
  const pathFrame = multiply(unturn, artMatrix(parent, box))
  const preferred = apply(labelFrame, local(route.label))
  const spots = routeSpots(route.points, curved).map((point) => apply(pathFrame, local(point)))
  const clear = clearLabel(words, preferred, spots, context.heads(unturn))
  return clear === preferred ? local(route.label) : apply(invert(labelFrame), clear)
}

function drawnOf(context: Context, node: Node, box: Box, parent: Matrix): Drawn {
  const text = prop(node, "text")
  const words = text === undefined || text.chars === "" ? undefined : text
  const geometry = prop(node, "geometry")
  if (geometry?.kind !== "line")
    return {
      geometry: shapeGeometry(geometry, box),
      text:
        words === undefined
          ? null
          : resolveText(words, context.theme, textArea(geometry, box.w, box.h), context.measure),
    }
  const route = routeOf(context, node, geometry)
  const { from, to, points } = route
  const local = (point: LineRoute["label"]) => ({ x: point.x - box.x, y: point.y - box.y })
  const hasLength = points.some((point) => point.x !== from.x || point.y !== from.y)
  const measured = words === undefined ? undefined : context.measure(words, context.theme, null)
  const plate =
    measured === undefined
      ? undefined
      : plateOf(measured, labelSpot(context, box, parent, geometry.route === "curve", route, measured))
  return {
    geometry: {
      kind: "line",
      from: local(from),
      to: local(to),
      points: points.map(local),
      route: geometry.route,
      arrows: hasLength ? geometry.arrows : ["none", "none"],
      ...(plate === undefined ? {} : { label: plate }),
    },
    text: words === undefined || plate === undefined ? null : labelText(words, context.theme, plate, context.measure),
  }
}

function shapeGeometry(geometry: Props["geometry"] | undefined, box: Box): ResolvedGeometry {
  if (geometry === undefined || geometry.kind === "rect" || geometry.kind === "ellipse" || geometry.kind === "icon")
    return geometry ?? { kind: "rect" }
  if (geometry.kind === "preset") return { kind: "preset", name: geometry.name, adjust: geometry.adjust ?? [] }
  if (geometry.kind === "path") return { ...geometry, ...scalePath(geometry.d, box.w, box.h) }
  return { kind: "rect" }
}

type Kept = {
  readonly theme: Theme
  readonly measure: Measure
  readonly box: LayoutBox
  readonly children: readonly Resolved[]
  readonly resolved: Resolved
}

const kept = new WeakMap<Node, Kept>()

const sameBox = (left: LayoutBox, right: LayoutBox) =>
  left.x === right.x &&
  left.y === right.y &&
  left.w === right.w &&
  left.h === right.h &&
  left.rotation === right.rotation &&
  left.flipH === right.flipH &&
  left.flipV === right.flipV &&
  left.fit?.origin.x === right.fit?.origin.x &&
  left.fit?.origin.y === right.fit?.origin.y &&
  left.fit?.pivot.x === right.fit?.pivot.x &&
  left.fit?.pivot.y === right.fit?.pivot.y

const sameList = (left: readonly Resolved[], right: readonly Resolved[]) =>
  left.length === right.length && left.every((each, at) => each === right[at])

const reads = (node: Node) => prop(node, "geometry")?.kind === "line"

function resolveNode(context: Context, node: Node, box: LayoutBox, parent: Matrix): Resolved {
  const { theme } = context
  const children = context.doom.children.has(node.id)
    ? nodesOf(context, node.id, contentMatrix(boxMatrix(parent, box), box))
    : []
  const before = kept.get(node)
  if (
    before !== undefined &&
    !reads(node) &&
    before.theme === theme &&
    before.measure === context.measure &&
    sameBox(before.box, box) &&
    sameList(before.children, children)
  )
    return before.resolved
  const resolved = resolveFresh(context, node, box, children, parent)
  if (!reads(node)) kept.set(node, { theme, measure: context.measure, box, children, resolved })
  return resolved
}

function resolveFresh(
  context: Context,
  node: Node,
  box: LayoutBox,
  children: readonly Resolved[],
  parent: Matrix,
): Resolved {
  const { theme } = context
  const strokes = resolvePaints(prop(node, "strokes"), theme)
  const drawn = node.type === "shape" ? drawnOf(context, node, box, parent) : null
  return {
    id: node.id,
    type: node.type === "frame" ? "frame" : "shape",
    box,
    opacity: prop(node, "opacity") ?? 1,
    fills: resolvePaints(prop(node, "fills"), theme),
    strokes,
    stroke: strokes.length === 0 ? null : (prop(node, "stroke") ?? plainStroke),
    radius: resolveRadius(prop(node, "radius")),
    effects: resolveEffects(prop(node, "effects"), theme),
    geometry: drawn?.geometry ?? null,
    text: drawn?.text ?? null,
    clip: prop(node, "clip") ?? false,
    mask: prop(node, "mask") ?? false,
    children,
  }
}

function nodesOf(context: Context, parent: NodeId, matrix: Matrix): readonly Resolved[] {
  return (context.doom.children.get(parent) ?? []).flatMap((id) => {
    const node = context.doom.nodes.get(id)
    const box = context.boxes.get(id)
    if (node === undefined || box === undefined || prop(node, "hidden") === true) return []
    return node.type === "frame" || node.type === "shape" ? [resolveNode(context, node, box, matrix)] : []
  })
}

export function resolveSlide(doom: Doom, slide: NodeId, measure: Measure): readonly Resolved[] {
  const { theme } = deckOf(doom)
  let sources: HeadSource[] | undefined
  const byAngle = new Map<string, readonly PlacedArrowhead[]>()
  const context: Context = {
    doom,
    theme,
    measure,
    boxes: solveLayout(doom, slide, measure),
    routes: new Map(),
    heads: (unturn) => {
      const key = unturn.join(",")
      const previous = byAngle.get(key)
      if (previous !== undefined) return previous
      sources ??= headSources(context, slide, identity)
      const heads = sources.flatMap(({ points, arrows, weight, matrix }) => {
        const inLabel = multiply(unturn, matrix)
        return placeArrowheads({ points, arrows }, weight, (point) => apply(inLabel, point))
      })
      byAngle.set(key, heads)
      return heads
    },
  }
  return nodesOf(context, slide, identity)
}

export function slideBackground(doom: Doom, slide: NodeId): readonly ResolvedPaint[] {
  const { theme } = deckOf(doom)
  const node = doom.nodes.get(slide)
  const own = node === undefined ? [] : resolvePaints(prop(node, "fills"), theme)
  return own.length > 0 ? own : [{ kind: "solid", color: theme.colors.background, opacity: 1 }]
}
