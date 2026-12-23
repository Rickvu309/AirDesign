import {
  type Graph,
  type Places,
  type Point,
  type Rect,
  flipped,
  holdersOf,
  overlaps,
  room,
  titleIn,
} from "./graph-shape.js"

export type Side = "top" | "right" | "bottom" | "left"
export type Route = {
  readonly points: readonly Point[]
  readonly sides: readonly [Side, Side]
  readonly along: readonly [number, number]
  readonly lane?: number
  readonly labelAt?: number
  readonly label?: Rect
  readonly cost: number
  readonly legs: readonly Rect[]
}

type Block = { readonly id: string; readonly rect: Rect; readonly clear: number }
export type Around = { readonly id: string; readonly rect: Rect }
export type View = { readonly bounds: Rect; readonly blocks: readonly Block[]; readonly groups: readonly Around[] }
export type Scene = {
  readonly places: Places
  readonly views: readonly [View, View]
  readonly holders: ReadonlyMap<string, readonly string[]>
}

export const titleClear = 6
const touch = 10

export function sceneOf(graph: Graph, places: Places): Scene {
  const view: View = {
    bounds: graph.box,
    blocks: [
      ...graph.boxes.map(({ id }) => ({ id, rect: places.get(id)!, clear: room.line })),
      ...graph.groups.flatMap(({ id, title }) =>
        title === undefined ? [] : [{ id: "", rect: titleIn(places.get(id)!, title), clear: titleClear }],
      ),
    ],
    groups: graph.groups.map(({ id }) => ({ id, rect: places.get(id)! })),
  }
  const turned: View = {
    bounds: flipped(view.bounds),
    blocks: view.blocks.map((block) => ({ ...block, rect: flipped(block.rect) })),
    groups: view.groups.map(({ id, rect }) => ({ id, rect: flipped(rect) })),
  }
  return {
    places,
    views: [view, turned],
    holders: new Map([...graph.boxes, ...graph.groups].map(({ id }) => [id, holdersOf(graph, id)])),
  }
}

const legRect = (a: Point, b: Point): Rect => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  w: Math.abs(a.x - b.x),
  h: Math.abs(a.y - b.y),
})

export const legsOf = (points: readonly Point[]) => points.slice(1).map((to, at) => legRect(points[at]!, to))
export const flat = (leg: Rect) => leg.h === 0

export function meeting(one: Rect, two: Rect): "clear" | "cross" | "touch" {
  if (flat(one) === flat(two)) return overlaps(one, two, room.line) ? "touch" : "clear"
  if (!overlaps(one, two, touch)) return "clear"
  const [level, upright] = flat(one) ? [one, two] : [two, one]
  return upright.x - level.x >= touch &&
    level.x + level.w - upright.x >= touch &&
    level.y - upright.y >= touch &&
    upright.y + upright.h - level.y >= touch
    ? "cross"
    : "touch"
}
