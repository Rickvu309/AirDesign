import type { Channel, End } from "./geometry.js"
import type { NodeId } from "./ids.js"
import type { GraphPlace, Layout } from "./layout.js"
import type { Site } from "./preset-geometry.js"
import { parentOf, propOf } from "./doom-walk.js"
import type { Doom, Node } from "./doom.js"

export type Graph = Extract<Layout, { mode: "graph" }>
export type Size = { readonly w: number; readonly h: number }
export type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Point = { readonly x: number; readonly y: number }

export type GraphEnd = {
  readonly child: number
  readonly target: NodeId
  readonly site: Site
  readonly along: number | undefined
}
export type GraphEdge = {
  readonly line: NodeId
  readonly ends: readonly [GraphEnd, GraphEnd]
  readonly laned: boolean
  readonly labelled: boolean
}
export type GraphRoute = {
  readonly along: readonly [number | undefined, number | undefined]
  readonly channels?: readonly Channel[]
  readonly label?: Channel
}

export type Laid = { readonly place: GraphPlace; readonly box: Rect }
type Routes = { readonly routes: ReadonlyMap<NodeId, GraphRoute>; readonly bends: readonly number[] }

const graphRouting = { maxBends: 6, portReach: 0.4, portStep: 0.05, sharedEndCost: 100 } as const

export const isHeading = (place: GraphPlace) => place.heading === true
export const spanOf = (place: GraphPlace) => (isHeading(place) ? 1 : (place.span ?? 1))
export const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)
const laneSpacing = (layout: Graph) => layout.rankGap / 4
export const laneRoom = (layout: Graph, bends: number): number =>
  bends === 0 ? layout.rankGap : layout.rankGap + (bends + 1) * laneSpacing(layout)
const lanesBeside = (layout: Graph, bends: number): number =>
  layout.arrange === "tree" ? layout.rankGap : bends === 0 ? 0 : layout.rankGap / 2 + (bends + 1) * laneSpacing(layout)
export const labelRoom = (layout: Graph, bends: number, plate: number): number =>
  Math.max(laneRoom(layout, bends), lanesBeside(layout, bends) + plate + 2 * laneSpacing(layout))

export function axesOf(direction: Graph["direction"]) {
  const right = direction === "right"
  return {
    lane: (right ? "x" : "y") as Channel["axis"],
    main: (size: Size) => (right ? size.w : size.h),
    cross: (size: Size) => (right ? size.h : size.w),
    mainAt: (rect: Rect) => (right ? rect.x : rect.y),
    crossOf: (point: Point) => (right ? point.y : point.x),
    alongCross: (site: Site) => (right ? site === "l" || site === "r" : site === "t" || site === "b"),
    forced: (main: number | null, cross: number | null) =>
      right ? ([main, cross] as const) : ([cross, main] as const),
    rect: (main: number, cross: number, size: Size): Rect => ({
      x: right ? main : cross,
      y: right ? cross : main,
      ...size,
    }),
  }
}

export const spotOn = (box: Rect, site: Site, along = 0.5): Point =>
  site === "t"
    ? { x: box.x + box.w * along, y: box.y }
    : site === "b"
      ? { x: box.x + box.w * along, y: box.y + box.h }
      : site === "l"
        ? { x: box.x, y: box.y + box.h * along }
        : site === "r"
          ? { x: box.x + box.w, y: box.y + box.h * along }
          : { x: box.x + box.w / 2, y: box.y + box.h / 2 }

export function graphEdges(
  doom: Doom,
  frame: NodeId,
  children: readonly { readonly node: Node; readonly place: GraphPlace }[],
  lines: readonly Node[],
): readonly GraphEdge[] {
  const index = new Map(children.map(({ node }, at) => [node.id, at] as const))
  const holder = (id: NodeId): number | undefined => {
    for (let at: NodeId | undefined = id, hops = 0; at !== undefined && hops <= doom.nodes.size; hops += 1) {
      const found = index.get(at)
      if (found !== undefined) return isHeading(children[found]!.place) ? undefined : found
      const up = parentOf(doom.nodes.get(at))
      at = up == null || up.id === frame ? undefined : up.id
    }
    return undefined
  }
  const endOf = (at: End): GraphEnd | undefined => {
    if (!("node" in at)) return undefined
    const child = holder(at.node)
    return child === undefined ? undefined : { child, target: at.node, site: at.site, along: at.along }
  }
  return lines.flatMap((line): GraphEdge[] => {
    const geometry = propOf(line, "geometry")
    if (geometry?.kind !== "line") return []
    const from = endOf(geometry.start)
    const to = endOf(geometry.end)
    if (from === undefined || to === undefined || from.child === to.child) return []
    const text = propOf(line, "text")
    return [
      {
        line: line.id,
        ends: [from, to],
        laned: geometry.channels !== undefined,
        labelled: text !== undefined && text.chars !== "",
      },
    ]
  })
}

function orders<T>(items: readonly T[]): readonly (readonly T[])[] {
  if (items.length <= 1) return [items]
  return items.flatMap((item, at) =>
    orders([...items.slice(0, at), ...items.slice(at + 1)]).map((rest) => [item, ...rest]),
  )
}

type Bend = { readonly edge: number; readonly top: number; readonly low: number }

function cheapest(bends: readonly Bend[]): readonly Bend[] {
  if (bends.length > graphRouting.maxBends) return bends
  const between = (at: number, bend: Bend) => at > Math.min(bend.top, bend.low) && at < Math.max(bend.top, bend.low)
  const crossing = (upper: Bend, lower: Bend) =>
    (Math.abs(upper.low - lower.top) < 0.5 ? graphRouting.sharedEndCost : 0) +
    Number(between(lower.top, upper)) +
    Number(between(upper.low, lower))
  const cost = (order: readonly Bend[]) =>
    sum(order.map((upper, at) => sum(order.slice(at + 1).map((lower) => crossing(upper, lower)))))
  return orders(bends).reduce((best, order) => (cost(order) < cost(best) ? order : best))
}

function trackBounds(laid: readonly Laid[], mainAt: (rect: Rect) => number, main: (size: Size) => number) {
  const bounds = new Map<number, { start: number; end: number }>()
  for (const { place, box } of laid) {
    if (spanOf(place) !== 1) continue
    const start = mainAt(box)
    const end = start + main(box)
    const known = bounds.get(place.rank)
    bounds.set(place.rank, {
      start: Math.min(known?.start ?? start, start),
      end: Math.max(known?.end ?? end, end),
    })
  }
  return bounds
}

export function routesOf(
  layout: Graph,
  laid: readonly Laid[],
  edges: readonly GraphEdge[],
  targetOf: (end: GraphEnd) => Rect | undefined,
): Routes {
  const axes = axesOf(layout.direction)
  const placed = edges.flatMap((edge) => {
    const from = targetOf(edge.ends[0])
    const to = targetOf(edge.ends[1])
    return from === undefined || to === undefined ? [] : [{ edge, boxes: [from, to] as const }]
  })
  const along = placed.map(({ edge }) => edge.ends.map((end) => end.along))
  const free = placed.map(({ edge }) => edge.ends.map((end) => end.along === undefined))
  const rankOf = (at: number, end: number) => laid[placed[at]!.edge.ends[end]!.child]!.place.rank
  const portOf = (at: number, end: number) => {
    const { edge, boxes } = placed[at]!
    return spotOn(boxes[end]!, edge.ends[end]!.site, along[at]![end])
  }
  const crossPort = (at: number, end: number) => axes.crossOf(portOf(at, end))
  if (layout.arrange === "ranks") {
    const sides = new Map<string, { at: number; end: number; toward: number }[]>()
    placed.forEach(({ edge, boxes }, at) =>
      edge.ends.forEach((end, which) => {
        if (!free[at]![which]) return
        const far = boxes[1 - which]!
        const toward = end.site === "t" || end.site === "b" ? far.x + far.w / 2 : far.y + far.h / 2
        const key = `${end.target} ${end.site}`
        sides.set(key, [...(sides.get(key) ?? []), { at, end: which, toward }])
      }),
    )
    for (const side of sides.values())
      side
        .toSorted((one, two) => one.toward - two.toward)
        .forEach(({ at, end }, k) => (along[at]![end] = (k + 1) / (side.length + 1)))
  }
  const routes = new Map<NodeId, GraphRoute>()
  const channels = new Map<number, number>()
  const labels = new Map<number, Channel>()
  type Spanning = { readonly at: number; readonly up: number; readonly low: number }
  const apartAt = (all: readonly Spanning[], labelled: readonly Spanning[], side: "up" | "low") =>
    Math.min(
      Infinity,
      ...labelled.flatMap((one) =>
        all
          .filter((other) => other.at !== one.at)
          .map((other) => Math.abs(crossPort(one.at, one[side]) - crossPort(other.at, other[side]))),
      ),
    )
  const ranks = Math.max(0, ...laid.map(({ place }) => place.rank + 1))
  const bounds = trackBounds(laid, axes.mainAt, axes.main)
  const bends: number[] = []
  for (let gap = 0; gap + 1 < ranks; gap += 1) {
    const spanning = placed.flatMap((_, at) => {
      const ranked = [rankOf(at, 0), rankOf(at, 1)]
      if (Math.min(...ranked) !== gap || Math.max(...ranked) !== gap + 1) return []
      const up = ranked[0] === gap ? 0 : 1
      return [{ at, up, low: 1 - up }]
    })
    if (layout.arrange === "ranks")
      for (const { at, up, low } of spanning) {
        const site = placed[at]!.edge.ends[up]!.site
        if (!free[at]![up] || !axes.alongCross(site)) continue
        const taken = spanning.filter((other) => other.at !== at).map((other) => crossPort(other.at, other.low))
        const toward = Math.sign(crossPort(at, low) - crossPort(at, up)) || 1
        while (
          taken.some((spot) => Math.abs(spot - crossPort(at, up)) < laneSpacing(layout)) &&
          Math.abs(along[at]![up]! - 0.5) < graphRouting.portReach
        )
          along[at]![up] = along[at]![up]! + toward * graphRouting.portStep
      }
    const bent = spanning
      .filter(({ at }) => !placed[at]!.edge.laned)
      .map(({ at, up, low }) => ({ edge: at, top: crossPort(at, up), low: crossPort(at, low) }))
      .filter(({ top, low }) => Math.abs(top - low) > 0.5)
    bends.push(bent.length)
    const before = bounds.get(gap)
    const after = bounds.get(gap + 1)
    if (before === undefined || after === undefined) continue
    const length = after.start - before.end
    const labelled = spanning.filter(({ at }) => placed[at]!.edge.labelled)
    const band = labelled.length === 0 ? 0 : Math.max(0, length - lanesBeside(layout, bent.length))
    const lower = band > 0 && apartAt(spanning, labelled, "low") >= apartAt(spanning, labelled, "up")
    const lanes = { start: lower ? before.end : before.end + band, end: lower ? after.start - band : after.start }
    for (const { at } of labelled)
      if (band > 0) labels.set(at, { axis: axes.lane, at: lower ? after.start - band / 2 : before.end + band / 2 })
    if (layout.arrange === "tree") {
      for (const { edge } of bent) channels.set(edge, (lanes.start + lanes.end) / 2)
      continue
    }
    const margin = layout.rankGap / 2
    if (band > 0) {
      const first = lower ? lanes.start + margin : lanes.end - margin - (bent.length + 1) * laneSpacing(layout)
      cheapest(bent).forEach(({ edge }, k) => channels.set(edge, first + (k + 1) * laneSpacing(layout)))
      continue
    }
    const room = length - 2 * margin
    cheapest(bent).forEach(({ edge }, k, order) =>
      channels.set(edge, before.end + margin + (room * (k + 1)) / (order.length + 1)),
    )
  }
  placed.forEach(({ edge }, at) => {
    const lane = channels.get(at)
    const assigned = [0, 1].map((end) => (free[at]![end] ? along[at]![end] : undefined)) as [
      number | undefined,
      number | undefined,
    ]
    const label = labels.get(at)
    routes.set(edge.line, {
      along: assigned,
      ...(lane === undefined ? {} : { channels: [{ axis: axes.lane, at: lane }] }),
      ...(label === undefined ? {} : { label }),
    })
  })
  return { routes, bends }
}

export function graphRoutes(doom: Doom, frame: NodeId, layout: Graph, boxes: ReadonlyMap<NodeId, Rect>) {
  const kids = (doom.children.get(frame) ?? []).flatMap((id) => {
    const node = doom.nodes.get(id)
    return node === undefined || propOf(node, "hidden") === true ? [] : [node]
  })
  const lines = kids.filter((node) => propOf(node, "geometry")?.kind === "line")
  const children = kids
    .filter((node) => propOf(node, "geometry")?.kind !== "line" && propOf(node, "absolute") !== true)
    .flatMap((node) => {
      const box = boxes.get(node.id)
      return box === undefined ? [] : [{ node, place: propOf(node, "graph") ?? { rank: 0 }, box }]
    })
  const targetOf = (end: GraphEnd): Rect | undefined => {
    const box = boxes.get(end.target)
    if (box === undefined) return undefined
    let x = box.x
    let y = box.y
    for (let at = parentOf(doom.nodes.get(end.target)), hops = 0; at != null && at.id !== frame; hops += 1) {
      const up = boxes.get(at.id)
      if (up === undefined || hops > doom.nodes.size) return undefined
      x += up.x
      y += up.y
      at = parentOf(doom.nodes.get(at.id))
    }
    return { x, y, w: box.w, h: box.h }
  }
  return routesOf(layout, children, graphEdges(doom, frame, children, lines), targetOf).routes
}

const planned = new WeakMap<ReadonlyMap<NodeId, Rect>, Map<NodeId, ReadonlyMap<NodeId, GraphRoute>>>()

export function graphRoute(
  doom: Doom,
  boxes: ReadonlyMap<NodeId, Rect>,
  frame: NodeId,
  line: NodeId,
): GraphRoute | undefined {
  const layout = propOf(doom.nodes.get(frame), "layout")
  if (layout?.mode !== "graph") return undefined
  const frames = planned.get(boxes) ?? new Map<NodeId, ReadonlyMap<NodeId, GraphRoute>>()
  planned.set(boxes, frames)
  const routes = frames.get(frame) ?? graphRoutes(doom, frame, layout, boxes)
  frames.set(frame, routes)
  return routes.get(line)
}
