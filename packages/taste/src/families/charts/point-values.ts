import { type Doom, type NodeId, pathSegments, propOf, type Resolved } from "@airdesign/doom"

import { choice, type Child, type Emphasis } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"

export const pointValuesProperty = {
  ...choice(["ends", "key", "all"], "ends"),
  type: 'ends, key or all: "ends" prints each line\'s last value at its end; "key" adds the focus series\' first, highest and lowest values; "all" prints every point\'s value, for a brief that asks for each one. A value that would sit on a line or touch another label is left out, the first, highest and lowest kept first',
}

const levels = new WeakMap<Kit, number>()
const headroom = 0.16
const steps: Readonly<Record<string, readonly number[]>> = { key: [2], all: [0, 1, 2] }

export const valueRoom = (printed: boolean, low: number, high: number) =>
  printed ? high + (high - low) * headroom : high

export const pointValueKits = (printed: string, kit: Kit): readonly Kit[] =>
  (steps[printed] ?? []).map((step) => {
    const each = { ...kit }
    levels.set(each, step)
    return each
  })

type Track = {
  readonly key: string
  readonly values: readonly (number | null)[]
  readonly emphasis: Emphasis
}

const prefix = "Point value: "

function shownAt(values: readonly (number | null)[], step: number): readonly number[] {
  const known = values.flatMap((value, at) => (value === null ? [] : [at]))
  const last = known.at(-1)
  const open = known.filter((at) => at !== last)
  if (open.length === 0 || last === undefined) return []
  if (step === 0) return open
  const value = (at: number) => values[at]!
  const highest = open.reduce((best, at) => (value(at) > value(best) ? at : best))
  const lowest = open.reduce((best, at) => (value(at) < value(best) ? at : best))
  const kept = new Set([open[0]!, highest, lowest])
  return open.filter((at) => kept.has(at) || (step === 1 && at % 2 === 0))
}

type Anchor = "bottom-left" | "bottom-right" | "top-left" | "top-right"
type Place = { readonly side: "above" | "below"; readonly align?: Anchor }

function placeOf(tracks: readonly Track[], track: Track, at: number): Place {
  const value = track.values[at]!
  const others = tracks.flatMap((other) =>
    other === track || other.values[at] === null || other.values[at] === undefined ? [] : [other.values[at]!],
  )
  const before = at === 0 ? null : (track.values[at - 1] ?? null)
  const after = track.values[at + 1] ?? null
  const under = others.length > 0 && others.every((other) => other > value)
  const over = others.length > 0 && !under && others.some((other) => other > value) ? false : !under
  if (before === null) {
    const side = after !== null && after > value && !under ? "below" : under ? "below" : "above"
    return { side, align: side === "above" ? "bottom-left" : "top-left" }
  }
  if (after === null) return { side: under ? "below" : "above" }
  const peak = value >= before && value >= after
  const dip = value <= before && value <= after
  const side = under ? "below" : over && dip ? "below" : "above"
  if (peak || dip) return { side }
  const falling = before > value
  const late = at * 2 > track.values.length - 1
  if (under || !over) {
    if (side === "above") return { side, align: falling ? "bottom-left" : "bottom-right" }
    return { side, align: falling ? "top-right" : "top-left" }
  }
  if (falling) return late ? { side: "below", align: "top-right" } : { side: "above", align: "bottom-left" }
  return late ? { side: "above", align: "bottom-right" } : { side: "below", align: "top-left" }
}

export function pointValues(
  tracks: readonly Track[],
  printed: (value: number) => string,
  kit: Kit,
  only?: string,
): readonly Child[] {
  const step = levels.get(kit)
  if (step === undefined) return []
  return tracks
    .filter(({ key }) => only === undefined || key === only)
    .flatMap((track) =>
      shownAt(track.values, step).map((at) => {
        const { side, align } = placeOf(tracks, track, at)
        return kit.part(
          "value-label",
          {
            name: `${prefix}${track.key} ${String(at + 1)}`,
            text: printed(track.values[at]!),
            emphasis: track.emphasis === "muted" ? "muted" : "default",
            side,
            from: "centre",
          },
          {
            plot: {
              x: at,
              y: track.values[at]!,
              ...(align === undefined ? {} : { align }),
            },
          },
        )
      }),
    )
}

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Point = { readonly x: number; readonly y: number }

const inside = (rect: Rect, { x, y }: Point) => x > rect.x && x < rect.x + rect.w && y > rect.y && y < rect.y + rect.h

function meets(rect: Rect, from: Point, to: Point): boolean {
  if (inside(rect, from) || inside(rect, to)) return true
  let low = 0
  let high = 1
  const dx = to.x - from.x
  const dy = to.y - from.y
  const edges: readonly (readonly [number, number])[] = [
    [-dx, from.x - rect.x],
    [dx, rect.x + rect.w - from.x],
    [-dy, from.y - rect.y],
    [dy, rect.y + rect.h - from.y],
  ]
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q <= 0) return false
      continue
    }
    const t = q / p
    if (p < 0) low = Math.max(low, t)
    else high = Math.min(high, t)
    if (low >= high) return false
  }
  return true
}

function trackOf(d: string, at: Point): readonly (readonly [Point, Point])[] {
  const pairs: (readonly [Point, Point])[] = []
  let from: Point | undefined
  for (const segment of pathSegments(d)) {
    if (segment.kind === "close") continue
    const to = { x: at.x + segment.to.x, y: at.y + segment.to.y }
    if (segment.kind !== "move" && from !== undefined) pairs.push([from, to])
    from = to
  }
  return pairs
}

export function pointValueClash({ doom, drawn }: { readonly doom: Doom; readonly drawn: Resolved }) {
  const inks: { readonly name: string; readonly ink: Rect }[] = []
  const tracks: { readonly name: string; readonly pairs: readonly (readonly [Point, Point])[] }[] = []
  const walk = (node: Resolved, x: number, y: number) => {
    const at = { x: x + node.box.x, y: y + node.box.y }
    const name = propOf(doom.nodes.get(node.id as NodeId), "name") ?? ""
    if (name.startsWith(prefix))
      for (const line of node.text?.lines ?? [])
        inks.push({ name, ink: { x: at.x + line.x, y: at.y + line.y, w: line.ink, h: line.h } })
    if (node.geometry?.kind === "path" && node.opacity > 0) tracks.push({ name, pairs: trackOf(node.geometry.d, at) })
    const origin = node.box.fit?.origin
    for (const kid of node.children) walk(kid, at.x - (origin?.x ?? 0), at.y - (origin?.y ?? 0))
  }
  walk(drawn, -drawn.box.x, -drawn.box.y)
  for (const { name, ink } of inks)
    for (const track of tracks)
      if (track.pairs.some(([from, to]) => meets(ink, from, to))) return `"${name}" sits on "${track.name}"`
  return undefined
}

export function valuesLeftOut(
  fold: Doom,
  ids: readonly NodeId[],
  series: unknown,
  only: string | undefined,
  key: boolean,
) {
  const tracks = Array.isArray(series) ? (series as readonly (readonly [string, readonly (number | null)[]])[]) : []
  const asked = tracks
    .filter(([name]) => only === undefined || name === only)
    .reduce((sum, [, values]) => sum + shownAt(values, key ? 2 : 0).length, 0)
  const shown = ids.filter((id) => (propOf(fold.nodes.get(id), "name") ?? "").startsWith(prefix)).length
  return shown < asked ? { shown, asked } : undefined
}
