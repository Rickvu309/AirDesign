import type { Point } from "@airdesign/doom"
import { fixedFacts } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { stateSides, type StateSide } from "../../../parts/index.js"

type Axis = "x" | "y"
export type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Port = { readonly point: Point; readonly side: StateSide; readonly along: number }
type Segment = { readonly from: Point; readonly to: Point }
type Label = { readonly text: string; readonly box: Rect; readonly align: "left" | "center" | "right" }
export type Edge = {
  readonly event: string
  readonly guard: string
  readonly from: string
  readonly to: string
  readonly name: string
  readonly words: readonly string[]
}

type Path = {
  readonly start: Port
  readonly end: Port
  readonly axis: Axis
  readonly lane: number | null
  readonly segments: readonly Segment[]
}
type Route = Path & { readonly label?: Label; readonly cost: number }
type Routing = {
  readonly lead: number
  readonly gap: number
  readonly clearance: number
  readonly loopGap: number
  readonly loopSpan: number
  readonly marker: number
  readonly port: number
  readonly attempts: number
  readonly style: TransitionStyle
}

const axes: Readonly<Record<StateSide, Axis>> = { t: "y", r: "x", b: "y", l: "x" }
const signs: Readonly<Record<StateSide, number>> = { t: -1, r: 1, b: 1, l: -1 }
const center = fixedFacts.half

const other = (axis: Axis): Axis => (axis === "x" ? "y" : "x")
const middle = (a: number, b: number) => (a + b) / 2
const length = ({ from, to }: Segment) => Math.abs(from.x - to.x) + Math.abs(from.y - to.y)
const bounds = ({ from, to }: Segment): Rect => ({
  x: Math.min(from.x, to.x),
  y: Math.min(from.y, to.y),
  w: Math.abs(from.x - to.x),
  h: Math.abs(from.y - to.y),
})

function pad(box: Rect, gap: number): Rect {
  return { x: box.x - gap, y: box.y - gap, w: box.w + 2 * gap, h: box.h + 2 * gap }
}

function touches(a: Rect, b: Rect) {
  return a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h
}

function inside(box: Rect, room: Rect) {
  return box.x >= room.x && box.y >= room.y && box.x + box.w <= room.x + room.w && box.y + box.h <= room.y + room.h
}

function ports(box: Rect, shares: readonly number[]): readonly Port[] {
  return stateSides.flatMap((side) =>
    shares.map((along) => ({
      side,
      along,
      point:
        axes[side] === "x"
          ? { x: box.x + (side === "r" ? box.w : 0), y: box.y + box.h * along }
          : { x: box.x + box.w * along, y: box.y + (side === "b" ? box.h : 0) },
    })),
  )
}

function forward(port: Port, next: Point, lead: number) {
  const axis = axes[port.side]
  return signs[port.side] * (next[axis] - port.point[axis]) >= lead
}

function pathOf(start: Port, end: Port, lane: number | null, lead: number): Path | undefined {
  const axis = axes[start.side]
  const from = start.point
  const to = end.point
  if (lane === null && (axis !== axes[end.side] || from[other(axis)] !== to[other(axis)])) return undefined
  const points = lane === null ? [from, to] : [from, { ...from, [axis]: lane }, { ...to, [axis]: lane }, to]
  const segments = points.slice(1).flatMap((point, index) => {
    const segment = { from: points[index]!, to: point }
    return length(segment) === 0 ? [] : [segment]
  })
  const first = segments[0]
  const last = segments.at(-1)
  if (first === undefined || last === undefined || !forward(start, first.to, lead) || !forward(end, last.from, lead))
    return undefined
  return { start, end, axis, lane, segments }
}

function lanesOf(start: Port, end: Port, lead: number, boxes: ReadonlyMap<string, Rect>): readonly number[] {
  const axis = axes[start.side]
  const from = start.point[axis]
  const to = end.point[axis]
  if (axes[end.side] !== axis) return [to]
  if (start.point[other(axis)] === end.point[other(axis)]) return []
  const span = axis === "x" ? "w" : "h"
  return [
    ...new Set([
      middle(from, to),
      from + signs[start.side] * lead,
      to + signs[end.side] * lead,
      ...[...boxes.values()].flatMap((box) => [box[axis] - lead, box[axis] + box[span] + lead]),
    ]),
  ]
}

export type TransitionStyle = "caption" | "body2"

export const transitionStyles = (kit: Kit): readonly TransitionStyle[] =>
  kit.number("{sizing.stateMachine.bodyLabels}") === 0 ? ["caption"] : ["body2", "caption"]

function labelForms(words: readonly string[], kit: Kit, style: TransitionStyle) {
  const whole = words.join(" ")
  const lines = [
    whole,
    ...words
      .slice(1)
      .map((_, index) => [words.slice(0, index + 1).join(" "), words.slice(index + 1).join(" ")].join("\n")),
    ...(words.length > 2 ? [words.join("\n")] : []),
  ]
  return lines.map((text) => ({ text, ...kit.labelSize(text, style) }))
}

function labelPositions(segment: Segment, words: ReturnType<typeof labelForms>[number], gap: number): readonly Label[] {
  const { from, to } = segment
  const { text, w, h } = words
  const x = middle(from.x, to.x)
  const y = middle(from.y, to.y)
  if (from.y === to.y)
    return [
      { text, align: "center", box: { x: x - w / 2, y: y - h - gap, w, h } },
      { text, align: "center", box: { x: x - w / 2, y: y + gap, w, h } },
    ]
  return [
    { text, align: "left", box: { x: x + gap, y: y - h / 2, w, h } },
    { text, align: "right", box: { x: x - w - gap, y: y - h / 2, w, h } },
  ]
}

function candidates(
  edge: Edge,
  boxes: ReadonlyMap<string, Rect>,
  portsByName: ReadonlyMap<string, readonly Port[]>,
  room: Rect,
  kit: Kit,
  { lead, gap, loopGap, loopSpan, port, clearance: keep, style }: Routing,
): readonly Route[] {
  const routes: Route[] = []
  const labels = labelForms(edge.words, kit, style)
  const loop = edge.from === edge.to
  const state = boxes.get(edge.from)
  const labelGap = loop ? loopGap : gap
  for (const start of portsByName.get(edge.from) ?? []) {
    for (const end of portsByName.get(edge.to) ?? []) {
      for (const lane of [null, ...lanesOf(start, end, lead, boxes)]) {
        const path = pathOf(start, end, lane, lead)
        if (path === undefined) continue
        const segments = path.segments.map(bounds)
        if (
          segments.some(
            (line) =>
              !inside(line, room) ||
              [...boxes].some(([id, box]) =>
                id === edge.from || id === edge.to ? touches(line, pad(box, -keep)) : touches(line, pad(box, keep)),
              ),
          )
        )
          continue
        const [, bridge, returnLeg] = path.segments
        if (loop && state !== undefined) {
          const sideLength = path.axis === "y" ? state.w : state.h
          const span = Math.min(loopSpan, sideLength * (1 - 2 * port))
          if (returnLeg === undefined || bridge === undefined || length(bridge) < span) continue
        }
        const cost =
          path.segments.reduce((sum, segment) => sum + length(segment), 0) +
          (path.segments.length - 1) * lead +
          (loop && start.side !== "t" ? loopSpan : 0) +
          (start.along === center ? 0 : gap) +
          (end.along === center ? 0 : gap)
        if (edge.words.length === 0) {
          routes.push({ ...path, cost })
          continue
        }
        for (const [index, segment] of path.segments.entries()) {
          if (loop && segment !== bridge) continue
          for (const [wrap, words] of labels.entries()) {
            const horizontal = segment.from.y === segment.to.y
            if (horizontal && !loop && words.w > length(segment)) continue
            for (const [side, label] of labelPositions(segment, words, labelGap).entries()) {
              const clearance = pad(label.box, keep)
              if (
                !inside(clearance, room) ||
                [...boxes.values()].some((box) => touches(clearance, box)) ||
                segments.some((line) => touches(clearance, line))
              )
                continue
              const preferred = horizontal && (path.segments.length === 1 || index === 1) && side === 0
              routes.push({ ...path, label, cost: cost + wrap * gap + (preferred ? 0 : lead) })
            }
          }
        }
      }
    }
  }
  return routes.toSorted((a, b) => a.cost - b.cost)
}

function compatible(a: Route, b: Route, clearance: number) {
  const aLines = a.segments.map(bounds)
  const bLines = b.segments.map(bounds)
  const aLabel = a.label && pad(a.label.box, clearance)
  const bLabel = b.label && pad(b.label.box, clearance)
  return (
    !aLines.some((line) => bLines.some((other) => touches(pad(line, clearance), other))) &&
    !(aLabel && bLines.some((line) => touches(line, aLabel))) &&
    !(bLabel && aLines.some((line) => touches(line, bLabel))) &&
    !(aLabel && bLabel && touches(aLabel, bLabel))
  )
}

export function routeEdges(
  edges: readonly Edge[],
  boxes: ReadonlyMap<string, Rect>,
  room: Rect,
  kit: Kit,
  routing: Routing,
): readonly (Edge & Route)[] | undefined {
  const { marker, clearance, port } = routing
  const portsByName = new Map(
    [...boxes].map(([id, box]) => [id, ports(box, box.w === marker ? [center] : [center, port, 1 - port])]),
  )
  const choices = edges
    .map((edge) => ({ edge, routes: candidates(edge, boxes, portsByName, room, kit, routing) }))
    .sort((a, b) => a.routes.length - b.routes.length)
  const placed: (Edge & Route)[] = []
  let attempts = routing.attempts
  const search = (index: number): boolean => {
    const choice = choices[index]
    if (choice === undefined) return true
    for (const route of choice.routes) {
      if (attempts-- <= 0) return false
      if (!placed.every((other) => compatible(route, other, clearance))) continue
      placed.push({ ...choice.edge, ...route })
      if (search(index + 1)) return true
      placed.pop()
    }
    return false
  }
  if (!search(0)) return undefined
  const byName = new Map(placed.map((route) => [route.name, route]))
  return edges.flatMap(({ name }) => byName.get(name) ?? [])
}
