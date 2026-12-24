import {
  type Doom,
  type End,
  type Matrix,
  type NodeId,
  type Point,
  type Resolved,
  applyMatrix,
  artMatrix,
  identityMatrix,
  invertMatrix,
  parentOf,
  propOf,
  readNodeId,
  routeSpots,
} from "@airdesign/doom"

import { counts } from "./tree/index.js"
import { fixedFacts } from "./tree/index.js"

export type LineProblem =
  | { readonly code: "line-behind-box"; readonly node: NodeId; readonly with: NodeId }
  | { readonly code: "line-corner"; readonly node: NodeId; readonly with: NodeId }
  | { readonly code: "line-crossing"; readonly node: NodeId; readonly with: NodeId; readonly count: number }
  | { readonly code: "line-bends"; readonly node: NodeId; readonly count: number }

type Segment = readonly [Point, Point]
type Connector = {
  readonly id: NodeId
  readonly ends: readonly [End, End]
  readonly points: readonly Point[]
  readonly gapped: boolean
  readonly elbow: boolean
}
type Box = {
  readonly id: NodeId
  readonly w: number
  readonly h: number
  readonly local: Matrix
  readonly area: Area
  readonly disc?: { readonly centre: Point; readonly slack: number }
}
export type LineCheck = {
  readonly everyPair?: boolean
  readonly tally?: { work: number; readonly limit: number }
}
type Area = { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number }

const allowedCrossings = counts({ slide: 0, poster: 9 })
const checkWork = counts({ segment: 8, pair: 8, crossing: 200, segmentPair: 4 })
const tolerance = fixedFacts.connectorTolerance
const near = (a: number, b: number) => Math.abs(a - b) <= tolerance
const same = (a: Point, b: Point) => near(a.x, b.x) && near(a.y, b.y)
const vector = (from: Point, to: Point): Point => ({ x: to.x - from.x, y: to.y - from.y })
const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x
const segmentsOf = (points: readonly Point[]): readonly Segment[] =>
  points.slice(1).map((to, index) => [points[index]!, to])

function areaOf(points: readonly Point[], grown = 0): Area {
  const xs = points.map(({ x }) => x)
  const ys = points.map(({ y }) => y)
  return {
    left: Math.min(...xs) - grown,
    top: Math.min(...ys) - grown,
    right: Math.max(...xs) + grown,
    bottom: Math.max(...ys) + grown,
  }
}

const apart = (a: Area, b: Area) =>
  a.right < b.left - tolerance ||
  b.right < a.left - tolerance ||
  a.bottom < b.top - tolerance ||
  b.bottom < a.top - tolerance

function geometryOf(doom: Doom, layers: readonly Resolved[]) {
  const boxes = new Map<NodeId, Box>()
  const obstacles: Box[] = []
  const lines: Connector[] = []
  const walk = (nested: readonly Resolved[], parent: Matrix) => {
    for (const layer of nested) {
      const id = readNodeId(layer.id)
      if (id === undefined || layer.opacity <= 0) continue
      const { box, geometry } = layer
      const frame = artMatrix(parent, { ...box, flipH: false, flipV: false })
      const visibleStroke =
        layer.stroke !== null && layer.stroke.weight > 0 && layer.strokes.some(({ opacity }) => opacity > 0)
      if (geometry?.kind === "line" && visibleStroke) {
        const source = propOf(doom.nodes.get(id), "geometry")
        if (
          source?.kind === "line" &&
          ("node" in source.start || "node" in source.end || geometry.arrows.some((arrow) => arrow !== "none"))
        ) {
          const art = box.flipH || box.flipV ? artMatrix(parent, box) : frame
          const points = routeSpots(geometry.points, geometry.route === "curve").map((point) => applyMatrix(art, point))
          lines.push({
            id,
            ends: [source.start, source.end],
            points: points.filter((point, index) => index === 0 || !same(point, points[index - 1]!)),
            gapped: (source.gap ?? 0) > 0,
            elbow: geometry.route === "elbow",
          })
        }
      } else if ((geometry === null || geometry.kind === "rect") && box.w > 0 && box.h > 0 && !layer.mask) {
        const round = near(box.w, box.h) && layer.radius.every((corner) => corner >= box.w / 2 - tolerance)
        const rect = {
          id,
          w: box.w,
          h: box.h,
          local: invertMatrix(frame),
          area: areaOf(
            [
              { x: 0, y: 0 },
              { x: box.w, y: 0 },
              { x: 0, y: box.h },
              { x: box.w, y: box.h },
            ].map((corner) => applyMatrix(frame, corner)),
          ),
          ...(round
            ? {
                disc: {
                  centre: applyMatrix(frame, { x: box.w / 2, y: box.h / 2 }),
                  slack: box.w * fixedFacts.half * fixedFacts.half,
                },
              }
            : {}),
        }
        boxes.set(id, rect)
        if (visibleStroke || layer.fills.some(({ opacity }) => opacity > 0)) obstacles.push(rect)
      }
      if (layer.children.length === 0) continue
      const origin = box.fit?.origin
      const at = origin === undefined ? undefined : applyMatrix(frame, { x: -origin.x, y: -origin.y })
      const [a, b, c, d] = frame
      walk(layer.children, at === undefined ? frame : [a, b, c, d, at.x, at.y])
    }
  }
  walk(layers, identityMatrix)
  return { boxes, obstacles, lines }
}

function throughBox([from, to]: Segment, { local, w, h }: Box): boolean {
  const a = applyMatrix(local, from)
  const b = applyMatrix(local, to)
  let enter = 0
  let leave = 1
  for (const [start, end, size] of [
    [a.x, b.x, w],
    [a.y, b.y, h],
  ] as const) {
    const span = end - start
    if (near(span, 0)) {
      if (start <= tolerance || start >= size - tolerance) return false
      continue
    }
    const nearEdge = -start / span
    const farEdge = (size - start) / span
    enter = Math.max(enter, Math.min(nearEdge, farEdge))
    leave = Math.min(leave, Math.max(nearEdge, farEdge))
    if (enter >= leave) return false
  }
  return (leave - enter) * Math.hypot(b.x - a.x, b.y - a.y) > tolerance
}

function centredOn(segments: readonly Segment[], disc: Box["disc"]): boolean {
  if (disc === undefined) return false
  const { centre, slack } = disc
  return segments.some(([from, to]) => {
    const span = vector(from, to)
    const length = Math.hypot(span.x, span.y)
    if (near(length, 0)) return false
    const offset = vector(from, centre)
    const along = (offset.x * span.x + offset.y * span.y) / (length * length)
    return along >= -tolerance && along <= 1 + tolerance && Math.abs(cross(span, offset)) / length <= slack
  })
}

function attached(doom: Doom, ends: readonly End[]): ReadonlySet<NodeId> {
  const exempt = new Set<NodeId>()
  for (const end of ends) {
    if (!("node" in end)) continue
    for (
      let at: NodeId | undefined = end.node;
      at !== undefined && !exempt.has(at);
      at = parentOf(doom.nodes.get(at))?.id
    )
      exempt.add(at)
  }
  return exempt
}

function atCorner(point: Point, box: Box): boolean {
  const { x, y } = applyMatrix(box.local, point)
  return (near(x, 0) || near(x, box.w)) && (near(y, 0) || near(y, box.h))
}

function bendsOf(segments: readonly Segment[]): number {
  let bends = 0
  for (let index = 1; index < segments.length; index += 1) {
    const a = vector(...segments[index - 1]!)
    const b = vector(...segments[index]!)
    if (!near(cross(a, b), 0) || a.x * b.x + a.y * b.y < 0) bends += 1
  }
  return bends
}

function raysAt(points: readonly Point[], index: number, share: number, at: Point): Segment | undefined {
  const before = points[near(share, 0) ? index - 1 : index]
  const after = points[near(share, 1) ? index + 2 : index + 1]
  return before === undefined || after === undefined ? undefined : [vector(at, before), vector(at, after)]
}

function alternate(a: Segment, b: Segment): boolean {
  const angle = ({ x, y }: Point) => Math.atan2(y, x)
  const rays = [
    ...a.map((point) => ({ angle: angle(point), line: 0 })),
    ...b.map((point) => ({ angle: angle(point), line: 1 })),
  ].sort((left, right) => left.angle - right.angle)
  return rays.every((ray, index) => {
    const next = rays[(index + 1) % rays.length]!
    return (
      ray.line !== next.line && !near(ray.angle, next.angle) && !near(Math.abs(ray.angle - next.angle), 2 * Math.PI)
    )
  })
}

type Route = { readonly points: readonly Point[]; readonly segments: readonly Segment[] }

function crossingsOf(a: Route, b: Route): number {
  const found: Point[] = []
  for (const [i, [from, to]] of a.segments.entries()) {
    const span = vector(from, to)
    for (const [j, [start, end]] of b.segments.entries()) {
      const other = vector(start, end)
      const divisor = cross(span, other)
      if (near(divisor, 0)) continue
      const offset = vector(from, start)
      const t = cross(offset, other) / divisor
      const u = cross(offset, span) / divisor
      if (t < -tolerance || t > 1 + tolerance || u < -tolerance || u > 1 + tolerance) continue
      const at = { x: from.x + t * span.x, y: from.y + t * span.y }
      if (found.some((prior) => same(prior, at))) continue
      const along = raysAt(a.points, i, t, at)
      const across = raysAt(b.points, j, u, at)
      if (along !== undefined && across !== undefined && alternate(along, across)) found.push(at)
    }
  }
  return found.length
}

function posterOf(doom: Doom, node: NodeId): NodeId | undefined {
  for (let at: NodeId | undefined = node; at !== undefined; at = parentOf(doom.nodes.get(at))?.id)
    if (propOf(doom.nodes.get(at), "origin")?.form === "poster") return at
  return undefined
}

export function lineProblems(
  doom: Doom,
  layers: readonly Resolved[],
  form?: keyof typeof allowedCrossings | "all",
  { everyPair = false, tally = { work: 0, limit: Number.POSITIVE_INFINITY } }: LineCheck = {},
): readonly LineProblem[] {
  const spent = (units: number) => (tally.work += units) > tally.limit
  const { boxes, obstacles, lines } = geometryOf(doom, layers)
  const problems: LineProblem[] = []
  type Crossing = Extract<LineProblem, { code: "line-crossing" }>
  const crossings = new Map<NodeId | undefined, Crossing[]>()
  const routes = lines.map((line) => {
    const segments = segmentsOf(line.points)
    const longest = Math.max(0, ...segments.map(([from, to]) => Math.hypot(to.x - from.x, to.y - from.y)))
    return { ...line, segments, area: areaOf(line.points), reach: areaOf(line.points, tolerance * longest + tolerance) }
  })
  for (const [index, line] of routes.entries()) {
    const { id: node, ends, points, segments } = line
    if (segments.length === 0) continue
    const exempt = attached(doom, ends)
    if (spent(obstacles.length + routes.length - index)) return problems
    for (const box of obstacles)
      if (
        (everyPair || !apart(line.area, box.area)) &&
        !spent(checkWork.segment * segments.length) &&
        !exempt.has(box.id) &&
        !centredOn(segments, box.disc) &&
        segments.some((segment) => throughBox(segment, box))
      )
        problems.push({ code: "line-behind-box", node, with: box.id })
    if (line.elbow) {
      const count = bendsOf(segments)
      if (count > 2) problems.push({ code: "line-bends", node, count })
    }
    for (const [index, end] of ends.entries()) {
      if (!("node" in end)) continue
      const box = boxes.get(end.node)
      const point = index === 0 ? points[0]! : points.at(-1)!
      if (box !== undefined && (atCorner(point, box) || (line.gapped && (end.along === 0 || end.along === 1))))
        problems.push({ code: "line-corner", node, with: box.id })
    }
    for (const other of routes.slice(index + 1)) {
      if (!everyPair && apart(line.reach, other.reach)) continue
      if (spent(checkWork.pair + checkWork.segmentPair * segments.length * other.segments.length)) return problems
      const count = crossingsOf(line, other)
      if (count === 0) continue
      const root = form === undefined ? posterOf(doom, node) : undefined
      const group = root !== undefined && root === posterOf(doom, other.id) ? root : undefined
      if (spent(checkWork.crossing * count)) return problems
      const faults = crossings.get(group) ?? []
      faults.push({ code: "line-crossing", node, with: other.id, count })
      crossings.set(group, faults)
    }
  }
  for (const [root, pairs] of crossings) {
    const cap = root === undefined && form !== "poster" ? allowedCrossings.slide : allowedCrossings.poster
    if (pairs.reduce((count, pair) => count + pair.count, 0) > cap) problems.push(...pairs)
  }
  return problems
}

const runAlong = (one: Segment, other: Segment, least: number) => {
  const flat = ([a, b]: Segment) => Math.abs(a.y - b.y) <= tolerance
  const upright = ([a, b]: Segment) => Math.abs(a.x - b.x) <= tolerance
  const shared = (a0: number, a1: number, b0: number, b1: number) =>
    Math.min(Math.max(a0, a1), Math.max(b0, b1)) - Math.max(Math.min(a0, a1), Math.min(b0, b1))
  if (flat(one) && flat(other) && Math.abs(one[0].y - other[0].y) <= tolerance)
    return shared(one[0].x, one[1].x, other[0].x, other[1].x) > least
  if (upright(one) && upright(other) && Math.abs(one[0].x - other[0].x) <= tolerance)
    return shared(one[0].y, one[1].y, other[0].y, other[1].y) > least
  return false
}

const onSegment = (point: Point, [a, b]: Segment) =>
  point.x >= Math.min(a.x, b.x) - tolerance &&
  point.x <= Math.max(a.x, b.x) + tolerance &&
  point.y >= Math.min(a.y, b.y) - tolerance &&
  point.y <= Math.max(a.y, b.y) + tolerance &&
  Math.abs((b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x)) <=
    tolerance * Math.hypot(b.x - a.x, b.y - a.y)

const bendsTouch = (points: readonly Point[], segments: readonly Segment[]) =>
  points.slice(1, -1).some((point) => segments.some((segment) => onSegment(point, segment)))

export function linesRunningTogether(
  doom: Doom,
  layers: readonly Resolved[],
  least: number,
): readonly (readonly [NodeId, NodeId])[] {
  const routes = geometryOf(doom, layers).lines.map((line) => ({
    id: line.id,
    points: line.points,
    segments: segmentsOf(line.points),
  }))
  return routes.flatMap((line, at) =>
    routes
      .slice(at + 1)
      .filter(
        (other) =>
          bendsTouch(line.points, other.segments) ||
          bendsTouch(other.points, line.segments) ||
          line.segments.some((one) => other.segments.some((two) => runAlong(one, two, least))),
      )
      .map((other) => [line.id, other.id] as const),
  )
}
