import type { Move, NodeId } from "@airdesign/doom"

export type Point = { readonly x: number; readonly y: number }
export type Place = Point & { readonly w: number; readonly h: number }
type Own = Place & { readonly scale: number; readonly opacity: number; readonly scroll: number; readonly lift: number }
type Hidden = { readonly by: NodeId; readonly beside: boolean }
export type Laid = {
  readonly size: { readonly w: number; readonly h: number }
  readonly later: (beats: number) => Laid
  readonly since: (layer: NodeId) => number
  readonly unmoved: (layer: NodeId) => boolean
  readonly rest: (layer: NodeId) => Place
  readonly own: (layer: NodeId) => Own
  readonly place: (layer: NodeId) => Place
  readonly toward: (layer: NodeId, point: Point) => Point
  readonly goes: (layer: NodeId, offset: Point) => Point
  readonly kids: (layer: NodeId) => readonly NodeId[]
  readonly beside: (layer: NodeId) => readonly NodeId[]
  readonly framed: (layer: NodeId) => boolean
  readonly within: (layer: NodeId, holder: NodeId) => boolean
  readonly pivot: (layer: NodeId) => readonly [number, number] | undefined
  readonly hollow: (layer: NodeId) => boolean
  readonly hides: (target: NodeId, there: Place, passes: readonly NodeId[]) => Hidden | undefined
  readonly text: (layer: NodeId) => string
}

type Timed = Omit<Move, "id" | "at" | "with" | "after" | "before" | "plus">
export type Moved = { readonly layer: NodeId; readonly at: number; readonly move: Timed }
export type Shift = Moved & { readonly field: "y" | "h"; readonly by: number }
export type Played = {
  readonly lands: Moved
  readonly beside: readonly Moved[]
  readonly shifts?: readonly Shift[]
  readonly hidden?: NodeId | undefined
}

export const settle = { x1: 0.16, y1: 1, x2: 0.3, y2: 1 } as const

export const middle = ({ x, y, w, h }: Place): Point => ({ x: x + w / 2, y: y + h / 2 })
export const far = (from: Point, to: Point) => Math.hypot(to.x - from.x, to.y - from.y)
export const clamp = (value: number, least = 0, most = 1) => Math.min(most, Math.max(least, value))
export const tidy = (value: number) => Math.round(value * 1_000) / 1_000

const alike = 0.1

export function standing({ rest, own }: Laid, layer: NodeId): Place {
  const [{ x, y, w, h }, now] = [rest(layer), own(layer)]
  return { x: x + now.x, y: y + now.y, w, h }
}

export const inColumn = (one: Place, other: Place) =>
  Math.abs(one.x - other.x) <= alike * one.w && Math.abs(one.w - other.w) <= alike * one.w
export const inLine = (one: Place, other: Place) =>
  Math.abs(one.y - other.y) <= alike * one.h && Math.abs(one.h - other.h) <= alike * one.h
