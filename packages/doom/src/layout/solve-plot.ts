import type { Align9, AxisPlace, Layout, PlotPlace, Scale } from "../model/index.js"
import type { Node } from "../model/index.js"

type Plot = Extract<Layout, { mode: "plot" }>
type Size = { readonly w: number; readonly h: number }
type Sizer = (node: Node, w: number | null, h: number | null) => Size
type Plotted = {
  readonly node: Node
  readonly place: PlotPlace
  readonly fills: { readonly w: boolean; readonly h: boolean }
}
type PlotBox = {
  readonly node: Node
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

type Axis = { readonly scale: Scale; readonly vertical: boolean; readonly lead: number; readonly room: number }
type Along = {
  readonly at: AxisPlace | undefined
  readonly shift: number
  readonly anchor: number
  readonly fills: boolean
  readonly marks: boolean
}
export type PlotReach = { readonly from: number; readonly to: number; readonly before: number; readonly after: number }
export type PlotArea = { readonly start: number; readonly size: number }
type Span = { readonly at: number; readonly size: number }

const factor = { top: 0, left: 0, center: 0.5, bottom: 1, right: 1 } as const
const anchorOf = (align: Align9 = "center-center", side: 0 | 1) => factor[align.split("-")[side] as keyof typeof factor]

function fraction(axis: Axis, value: number): number {
  const { scale } = axis
  if (scale.kind === "band") return (value + 0.5) / scale.count
  const share = (value - scale.min) / (scale.max - scale.min)
  return axis.vertical ? 1 - share : share
}

function reach(axis: Axis, along: Along, own: number): PlotReach {
  const { at, shift } = along
  if (at === undefined) return { from: 0, to: 1, before: shift, after: shift }
  if (at === "start") return { from: 0, to: 0, before: shift - own, after: shift }
  if (at === "end") return { from: 1, to: 1, before: shift, after: shift + own }
  if (typeof at === "number") {
    const spot = fraction(axis, at)
    const before = shift - along.anchor * own
    return { from: spot, to: spot, before, after: before + own }
  }
  const [a, b] = [fraction(axis, at[0]), fraction(axis, at[1])]
  return { from: Math.min(a, b), to: Math.max(a, b), before: shift, after: shift }
}

function lowsOf(all: readonly PlotReach[]): PlotReach[] {
  const kept: PlotReach[] = []
  let least = Number.POSITIVE_INFINITY
  for (const reach of all.toSorted((a, b) => a.from - b.from || a.before - b.before))
    if (reach.before < least) {
      kept.push(reach)
      least = reach.before
    }
  return kept
}

function highsOf(all: readonly PlotReach[]): PlotReach[] {
  const kept: PlotReach[] = []
  let most = Number.NEGATIVE_INFINITY
  for (const reach of all.toSorted((a, b) => b.to - a.to || b.after - a.after))
    if (reach.after > most) {
      kept.push(reach)
      most = reach.after
    }
  return kept
}

export const plotPairs = 100_000

function fitSize(lows: readonly PlotReach[], highs: readonly PlotReach[], room: number): number {
  let size = room
  let compared = 0
  for (const high of highs)
    for (const low of lows) {
      if (low.from >= high.to) break
      compared += 1
      if (compared > plotPairs) return size
      size = Math.min(size, (room - high.after + low.before) / (high.to - low.from))
    }
  return size
}

export function plotFit(reaches: readonly PlotReach[], room: number): PlotArea {
  const all: readonly PlotReach[] = [{ from: 0, to: 1, before: 0, after: 0 }, ...reaches]
  const size = Math.max(0, fitSize(lowsOf(all), highsOf(all), room))
  return { start: Math.max(...all.map((each) => -each.before - each.from * size)), size }
}

function sizing(axis: Axis, along: Along): "area" | "mark" | "room" | "own" {
  if (along.at === undefined || Array.isArray(along.at)) return "area"
  if (!along.fills) return "own"
  if (typeof along.at !== "number") return "room"
  return axis.scale.kind === "band" ? "mark" : "own"
}

function solveAxis(axis: Axis, alongs: readonly Along[], own: (index: number) => number): readonly Span[] {
  const kinds = alongs.map((along) => sizing(axis, along))
  const owned = kinds.map((kind, index) => (kind === "own" ? own(index) : 0))
  const area = plotFit(
    alongs.flatMap((along, index) =>
      kinds[index] === "own" || kinds[index] === "area" ? [reach(axis, along, owned[index]!)] : [],
    ),
    axis.room,
  )
  const { scale } = axis
  const mark = scale.kind === "band" ? Math.min((area.size / scale.count) * scale.share, scale.max ?? Infinity) : 0
  const roomOf = (along: Along) =>
    Math.max(0, along.at === "start" ? area.start + along.shift : axis.room - area.start - area.size - along.shift)
  return alongs.map((along, index) => {
    const kind = kinds[index]
    const span = reach(axis, along, kind === "mark" ? mark : kind === "room" ? roomOf(along) : owned[index]!)
    const inset = along.marks && Array.isArray(along.at) ? mark / 2 : 0
    return {
      at: axis.lead + area.start + span.from * area.size + span.before + inset,
      size: Math.max(0, (span.to - span.from) * area.size + span.after - span.before - inset * 2),
    }
  })
}

export function plotBoxes(
  layout: Plot,
  children: readonly Plotted[],
  w: number,
  h: number,
  sizeOf: Sizer,
): readonly PlotBox[] {
  const { padding } = layout
  const across = solveAxis(
    { scale: layout.x, vertical: false, lead: padding.l, room: Math.max(0, w - padding.l - padding.r) },
    children.map(({ place, fills }) => ({
      at: place.x,
      shift: place.offset?.x ?? 0,
      anchor: anchorOf(place.align, 1),
      fills: fills.w,
      marks: place.between === "marks",
    })),
    (index) => sizeOf(children[index]!.node, null, null).w,
  )
  const down = solveAxis(
    { scale: layout.y, vertical: true, lead: padding.t, room: Math.max(0, h - padding.t - padding.b) },
    children.map(({ place, fills }) => ({
      at: place.y,
      shift: place.offset?.y ?? 0,
      anchor: anchorOf(place.align, 0),
      fills: fills.h,
      marks: place.between === "marks",
    })),
    (index) => sizeOf(children[index]!.node, across[index]!.size, null).h,
  )
  return children.map(({ node }, index) => ({
    node,
    x: across[index]!.at,
    y: down[index]!.at,
    w: across[index]!.size,
    h: down[index]!.size,
  }))
}
