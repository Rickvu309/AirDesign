import { spend, type Tally, wasStopped } from "./layout-tally.js"
import { deckOf, limits } from "../model/index.js"
import type { NodeId } from "../model/index.js"
import { childrenOf, parentOf } from "../model/index.js"
import type { Rect } from "../model/index.js"
import { placeArrowheads, type PlacedArrowhead } from "./layout-arrowheads.js"
import { windowOn } from "./layout-line-crossing.js"
import { apply, artMatrix, boxMatrix, contentMatrix, identity, invert, multiply, type Matrix } from "../model/index.js"
import { lineRoute, routeSpots, type LineRoute } from "./line-ends.js"
import { bendRadius } from "./route-segments.js"
import type { Measure } from "./measure.js"
import { scalePath } from "../model/index.js"
import { textArea } from "./preset-geometry.js"
import { inKindTable, ownsArt } from "../model/index.js"
import type { StrokeStyle } from "../model/index.js"
import type { PropName, Props } from "../model/index.js"
import { resolveEffects, resolvePaints, resolveRadius } from "./resolve-paint.js"
import { resolveText } from "./resolve-text.js"
import { labelText, plateOf } from "./line-label.js"
import { clearLabel, meets, rectAround } from "./place-line-label.js"
import type { Box, LayoutBox, Point, Resolved, ResolvedGeometry, ResolvedPaint, ResolvedText } from "../model/index.js"
import type { Node, Doom } from "../model/index.js"
import { solveLayout } from "./solve-layout.js"
import type { Theme } from "../model/index.js"

type Context = {
  readonly doom: Doom
  readonly theme: Theme
  readonly measure: Measure
  readonly boxes: ReadonlyMap<NodeId, LayoutBox>
  readonly routes: Map<NodeId, LineRoute>
  readonly heads: (unturn: Matrix) => readonly PlacedArrowhead[]
  readonly bars: (unturn: Matrix) => readonly Bar[]
  readonly blocks: () => readonly Block[]
  readonly plates: Block[]
  readonly tally: Tally
  readonly everyBox: boolean
  readonly placeLabels: boolean
  readonly unturned: (unturn: Matrix) => (block: Block) => Rect
}

type Block = { readonly id: string; readonly corners: readonly Point[] }
type Bar = { readonly pair: string; readonly bar: PlacedArrowhead }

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

type StrokeSource = {
  readonly pair: string
  readonly curved: boolean
  readonly radius: number
  readonly points: LineRoute["points"]
  readonly arrows: Line["arrows"]
  readonly weight: number
  readonly matrix: Matrix
}

function strokeSources(context: Context, parent: NodeId, content: Matrix): StrokeSource[] {
  return childrenOf(context.doom, parent).flatMap((node) => {
    const box = context.boxes.get(node.id)
    if (box === undefined || prop(node, "hidden") === true || prop(node, "opacity") === 0) return []
    const nested = strokeSources(context, node.id, contentMatrix(boxMatrix(content, box), box))
    const geometry = prop(node, "geometry")
    if (geometry?.kind !== "line") return nested
    const paints = resolvePaints(prop(node, "strokes"), context.theme)
    const stroke = prop(node, "stroke") ?? plainStroke
    if (paints.length === 0 || stroke.weight <= 0 || (stroke.sides !== undefined && paints[0]?.kind === "solid"))
      return nested
    const points = routeOf(context, node, geometry).points.map(({ x, y }) => ({ x: x - box.x, y: y - box.y }))
    const source = {
      pair: pairOf(node.id, geometry),
      curved: geometry.route === "curve",
      radius: bendRadius(prop(node, "radius")),
      points,
      arrows: geometry.arrows,
      weight: stroke.weight,
      matrix: artMatrix(content, box),
    }
    return [source, ...nested]
  })
}

const shows = (context: Context, node: Node) =>
  resolvePaints(prop(node, "fills"), context.theme).length > 0 ||
  resolvePaints(prop(node, "strokes"), context.theme).length > 0 ||
  (prop(node, "text")?.chars ?? "") !== "" ||
  ownsArt(prop(node, "geometry"))

function blockSources(context: Context, parent: NodeId, content: Matrix): Block[] {
  return childrenOf(context.doom, parent).flatMap((node) => {
    const box = context.boxes.get(node.id)
    if (box === undefined || prop(node, "hidden") === true || prop(node, "opacity") === 0) return []
    const frame = boxMatrix(content, box)
    const nested = blockSources(context, node.id, contentMatrix(frame, box))
    if (prop(node, "geometry")?.kind === "line" || !shows(context, node)) return nested
    const corners = [
      { x: 0, y: 0 },
      { x: box.w, y: 0 },
      { x: box.w, y: box.h },
      { x: 0, y: box.h },
    ].map((corner) => apply(frame, corner))
    return [{ id: node.id, corners }, ...nested]
  })
}

function pairOf(id: NodeId, { start, end }: Line): string {
  const ends = [start, end].map((each) => ("node" in each ? each.node : undefined))
  return ends.every((each) => each !== undefined) ? ends.toSorted().join(" ") : id
}

function barOf(pair: string, from: Point, to: Point): Bar {
  const box = rectAround([from, to])
  return { pair, bar: { box, overlaps: (ink) => windowOn(from, to, ink) !== null } }
}

const holds = (rect: Rect, { x, y }: Point) =>
  x > rect.x + 1 && x < rect.x + rect.w - 1 && y > rect.y + 1 && y < rect.y + rect.h - 1

const edgesOf = ({ x, y, w, h }: Rect): readonly Rect[] => [
  { x, y, w, h: 1 },
  { x, y: y + h - 1, w, h: 1 },
  { x, y, w: 1, h },
  { x: x + w - 1, y, w: 1, h },
]

function blocksFor(context: Context, line: Node, geometry: Line, unturn: Matrix, spots: readonly Point[]) {
  const ends = new Set([geometry.start, geometry.end].flatMap((end) => ("node" in end ? [end.node as string] : [])))
  const above = new Set<string>()
  for (let at = parentOf(line)?.id; at !== undefined; at = parentOf(context.doom.nodes.get(at))?.id) above.add(at)
  const outer = [spots[0]!, spots.at(-1)!]
  const sources = [...context.blocks(), ...context.plates]
  spend(context.tally, 4 * sources.length)
  const unturned = context.unturned(unturn)
  const boxes = sources.flatMap((block) => {
    const { id } = block
    const box = unturned(block)
    if (above.has(id)) return []
    if (!ends.has(id) && outer.some((end) => holds(box, end))) return edgesOf(box).map((edge) => ({ id, box: edge }))
    return [{ id, box }]
  })
  return boxes
}

function labelSpot(
  context: Context,
  node: Node,
  geometry: Line,
  box: Box,
  parent: Matrix,
  route: LineRoute,
  words: Pick<ReturnType<Measure>, "w" | "h">,
) {
  const local = ({ x, y }: LineRoute["label"]) => ({ x: x - box.x, y: y - box.y })
  const frame = boxMatrix(parent, box)
  const unturn = invert([frame[0], frame[1], frame[2], frame[3], 0, 0])
  const labelFrame = multiply(unturn, frame)
  const pathFrame = multiply(unturn, artMatrix(parent, box))
  const preferred = apply(labelFrame, local(route.label))
  const spots = routeSpots(route.points, geometry.route === "curve", bendRadius(prop(node, "radius"))).map((point) =>
    apply(pathFrame, local(point)),
  )
  const blocks = context.placeLabels ? blocksFor(context, node, geometry, unturn, spots) : []
  const pair = pairOf(node.id, geometry)
  const bars = () => context.bars(unturn).flatMap((each) => (each.pair === pair ? [] : [each.bar]))
  const clear = context.placeLabels
    ? clearLabel(
        words,
        preferred,
        spots,
        context.heads(unturn),
        blocks.map(({ box: each }) => each),
        bars,
        context.everyBox,
        context.tally,
      )
    : preferred
  const plate = plateOf(words, clear)
  const turnBack = invert(unturn)
  context.plates.push({
    id: node.id,
    corners: [
      { x: plate.x, y: plate.y },
      { x: plate.x + plate.w, y: plate.y },
      { x: plate.x + plate.w, y: plate.y + plate.h },
      { x: plate.x, y: plate.y + plate.h },
    ].map((corner) => apply(turnBack, corner)),
  })
  const over = blocks.find((block) => meets(block.box, plate))?.id
  return {
    at: clear === preferred ? local(route.label) : apply(invert(labelFrame), clear),
    ...(over === undefined ? {} : { over }),
  }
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
  const spot = measured === undefined ? undefined : labelSpot(context, node, geometry, box, parent, route, measured)
  const plate = measured === undefined || spot === undefined ? undefined : plateOf(measured, spot.at)
  return {
    geometry: {
      kind: "line",
      from: local(from),
      to: local(to),
      points: points.map(local),
      route: geometry.route,
      arrows: hasLength ? geometry.arrows : ["none", "none"],
      ...(plate === undefined ? {} : { label: plate }),
      ...(spot?.over === undefined ? {} : { over: spot.over }),
    },
    text: words === undefined || plate === undefined ? null : labelText(words, context.theme, plate, context.measure),
  }
}

function shapeGeometry(geometry: Props["geometry"] | undefined, box: Box): ResolvedGeometry {
  if (geometry === undefined || geometry.kind === "rect" || geometry.kind === "ellipse" || inKindTable(geometry))
    return geometry ?? { kind: "rect" }
  if (geometry.kind === "preset") return { kind: "preset", name: geometry.name, adjust: geometry.adjust ?? [] }
  if (geometry.kind === "path") {
    const joined = geometry.more === undefined ? geometry.d : geometry.d + geometry.more.join("")
    const scaled = scalePath(joined, box.w, box.h)
    return {
      kind: "path",
      d: scaled.d,
      ...(scaled.bounds === undefined ? {} : { bounds: scaled.bounds }),
      ...(geometry.fillStroke === undefined ? {} : { fillStroke: geometry.fillStroke }),
      ...(geometry.fillRule === undefined ? {} : { fillRule: geometry.fillRule }),
    }
  }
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

function resolveNode(context: Context, node: Node, box: LayoutBox, parent: Matrix, depth: number): Resolved {
  const { theme } = context
  const children = context.doom.children.has(node.id)
    ? nodesOf(context, node.id, contentMatrix(boxMatrix(parent, box), box), depth + 1)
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
  const waiting = resolved.text?.lines.some((line) => line.pending) === true
  if (!reads(node) && !waiting) kept.set(node, { theme, measure: context.measure, box, children, resolved })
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

function shown(context: Context, id: NodeId): { readonly node: Node; readonly box: LayoutBox } | undefined {
  const node = context.doom.nodes.get(id)
  const box = context.boxes.get(id)
  if (node === undefined || box === undefined || prop(node, "hidden") === true) return undefined
  return node.type === "frame" || node.type === "shape" ? { node, box } : undefined
}

function nodeAt(context: Context, id: NodeId, matrix: Matrix, depth: number): readonly Resolved[] {
  const found = shown(context, id)
  return found === undefined ? [] : [resolveNode(context, found.node, found.box, matrix, depth)]
}

function placedIn(matrix: Matrix, box: LayoutBox): LayoutBox {
  const [cos, sin] = matrix
  const x = matrix[4] + (cos * box.w) / 2 - (sin * box.h) / 2 - box.w / 2
  const y = matrix[5] + (sin * box.w) / 2 + (cos * box.h) / 2 - box.h / 2
  return { ...box, x, y, rotation: (Math.atan2(sin, cos) * 180) / Math.PI }
}

function flattened(context: Context, parent: NodeId, matrix: Matrix): readonly Resolved[] {
  const flat: Resolved[] = []
  const under = (id: NodeId, within: Matrix) =>
    (context.doom.children.get(id) ?? []).map((child) => ({ child, within })).reverse()
  const waiting = under(parent, identity)
  for (let step = waiting.pop(); step !== undefined; step = waiting.pop()) {
    const found = shown(context, step.child)
    if (found === undefined) continue
    const own = boxMatrix(step.within, found.box)
    flat.push(resolveFresh(context, found.node, placedIn(own, found.box), [], matrix))
    waiting.push(...under(step.child, contentMatrix(own, found.box)))
  }
  return flat
}

function nodesOf(context: Context, parent: NodeId, matrix: Matrix, depth: number): readonly Resolved[] {
  if (depth > limits.depth) return flattened(context, parent, matrix)
  return (context.doom.children.get(parent) ?? []).flatMap((id) => nodeAt(context, id, matrix, depth))
}

export function resolveSlide(
  doom: Doom,
  slide: NodeId,
  measure: Measure,
  boxes: ReadonlyMap<NodeId, LayoutBox> = solveLayout(doom, slide, measure),
): readonly Resolved[] {
  const { layers } = resolveSlideChecked(doom, slide, measure, boxes)
  return layers === "stopped" ? [] : layers
}

type LayoutLimits = { readonly limit?: number; readonly everyBox?: boolean; readonly placeLabels?: boolean }

type Checked = { readonly layers: readonly Resolved[] | "stopped"; readonly work: number }

export function resolveSlideChecked(
  doom: Doom,
  slide: NodeId,
  measure: Measure,
  boxes: ReadonlyMap<NodeId, LayoutBox>,
  limits: LayoutLimits = {},
): Checked {
  const context = contextOf(doom, slide, measure, boxes, limits)
  try {
    return { layers: nodesOf(context, slide, identity, 1), work: context.tally.work }
  } catch (error) {
    if (wasStopped(error)) return { layers: "stopped", work: context.tally.work }
    throw error
  }
}

export function* resolveSlideSteps(
  doom: Doom,
  slide: NodeId,
  measure: Measure,
  boxes: ReadonlyMap<NodeId, LayoutBox>,
  limits: LayoutLimits = {},
): Generator<number, Checked> {
  const context = contextOf(doom, slide, measure, boxes, limits)
  const layers: Resolved[] = []
  try {
    for (const id of doom.children.get(slide) ?? []) {
      layers.push(...nodeAt(context, id, identity, 1))
      yield context.tally.work
    }
  } catch (error) {
    if (wasStopped(error)) return { layers: "stopped", work: context.tally.work }
    throw error
  }
  return { layers, work: context.tally.work }
}

function contextOf(
  doom: Doom,
  slide: NodeId,
  measure: Measure,
  boxes: ReadonlyMap<NodeId, LayoutBox>,
  { limit = Number.POSITIVE_INFINITY, everyBox = false, placeLabels = true }: LayoutLimits,
): Context {
  const { theme } = deckOf(doom)
  let sources: StrokeSource[] | undefined
  const barsByAngle = new Map<string, readonly Bar[]>()
  let blocks: Block[] | undefined
  const byAngle = new Map<string, readonly PlacedArrowhead[]>()
  const rectsByAngle = new Map<string, WeakMap<Block, Rect>>()
  const context: Context = {
    doom,
    theme,
    measure,
    boxes,
    routes: new Map(),
    plates: [],
    tally: { work: 0, limit },
    everyBox,
    placeLabels,
    unturned: (unturn) => {
      const key = unturn.join(",")
      let held = rectsByAngle.get(key)
      if (held === undefined) rectsByAngle.set(key, (held = new WeakMap()))
      const rects = held
      return (block) => {
        let rect = rects.get(block)
        if (rect === undefined)
          rects.set(block, (rect = rectAround(block.corners.map((corner) => apply(unturn, corner)))))
        return rect
      }
    },
    blocks: () => (blocks ??= blockSources(context, slide, identity)),
    heads: (unturn) => {
      const key = unturn.join(",")
      const previous = byAngle.get(key)
      if (previous !== undefined) return previous
      sources ??= strokeSources(context, slide, identity)
      const heads = sources.flatMap(({ points, arrows, weight, matrix }) => {
        const inLabel = multiply(unturn, matrix)
        return placeArrowheads({ points, arrows }, weight, (point) => apply(inLabel, point))
      })
      byAngle.set(key, heads)
      return heads
    },
    bars: (unturn) => {
      const key = unturn.join(",")
      const previous = barsByAngle.get(key)
      if (previous !== undefined) return previous
      sources ??= strokeSources(context, slide, identity)
      const bars = sources.flatMap(({ pair, curved, radius, points, matrix }) => {
        const inLabel = multiply(unturn, matrix)
        const spots = routeSpots(points, curved, radius).map((point) => apply(inLabel, point))
        return spots.slice(1).map((to, at) => barOf(pair, spots[at]!, to))
      })
      barsByAngle.set(key, bars)
      return bars
    },
  }
  return context
}

export function slideBackground(doom: Doom, slide: NodeId): readonly ResolvedPaint[] {
  const { theme } = deckOf(doom)
  const node = doom.nodes.get(slide)
  const own = node === undefined ? [] : resolvePaints(prop(node, "fills"), theme)
  return own.length > 0 ? own : [{ kind: "solid", color: theme.colors.background, opacity: 1 }]
}
