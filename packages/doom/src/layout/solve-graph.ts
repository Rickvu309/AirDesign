import type { NodeId } from "../model/index.js"
import type { GraphPlace, Track } from "../model/index.js"
import type { Node } from "../model/index.js"
import {
  type Graph,
  type GraphEdge,
  type GraphEnd,
  type Laid,
  type Rect,
  type Size,
  axesOf,
  isHeading,
  labelRoom,
  laneRoom,
  routesOf,
  spanOf,
  spotOn,
  sum,
} from "./graph-routes.js"

type Sizer = (node: Node, w: number | null, h: number | null) => Size
type Within = (node: Node, size: Size) => (target: NodeId) => Rect | undefined

export type GraphChild = {
  readonly node: Node
  readonly place: GraphPlace
  readonly fills: { readonly w: boolean; readonly h: boolean }
}

function widened(least: readonly number[], room: number): readonly number[] {
  let rest = room
  let count = least.length
  let level = count === 0 ? 0 : rest / count
  for (const each of least.toSorted((one, two) => two - one)) {
    if (each <= level) break
    rest -= each
    count -= 1
    level = count === 0 ? 0 : rest / count
  }
  return least.map((each) => Math.max(each, level))
}

type CrossPlan = {
  readonly offsets: ReadonlyMap<number, number>
  readonly extent: number
  readonly totals?: ReadonlyMap<number, number>
}
type Block = { readonly size: number; readonly at: number; readonly placed: readonly (readonly [number, number])[] }

function treeCross(
  children: readonly GraphChild[],
  edges: readonly GraphEdge[],
  crossOf: (child: number) => number,
  portAt: (end: GraphEnd) => number,
  gap: number,
): CrossPlan {
  const links = new Map<number, { readonly up: GraphEnd; readonly down: GraphEnd }>()
  for (const { ends } of edges) {
    const [one, two] = ends
    const ranks = [children[one.child]!.place.rank, children[two.child]!.place.rank]
    if (ranks[0] === ranks[1]) continue
    const [up, down] = ranks[0]! < ranks[1]! ? [one, two] : [two, one]
    if (!links.has(down.child)) links.set(down.child, { up, down })
  }
  const kids = children.map(() => [] as number[])
  const roots: number[] = []
  children.forEach(({ place }, at) => {
    if (isHeading(place)) return
    const link = links.get(at)
    if (link === undefined) roots.push(at)
    else kids[link.up.child]!.push(at)
  })
  const heights = new Map<number, number>()
  const heightOf = (at: number): number => {
    const known = heights.get(at)
    if (known !== undefined) return known
    const height = kids[at]!.length === 0 ? 0 : 1 + Math.max(...kids[at]!.map(heightOf))
    heights.set(at, height)
    return height
  }
  const inPort = (at: number) => {
    const link = links.get(at)
    return link === undefined ? crossOf(at) / 2 : portAt(link.down)
  }
  const outPort = (at: number) => sum(kids[at]!.map((kid) => portAt(links.get(kid)!.up))) / kids[at]!.length
  const stack = (members: readonly number[], space: number) => {
    let at = 0
    const parts = members.map((member) => {
      const block = blockOf(member)
      const top = at
      at += block.size + space
      return { member, top, block }
    })
    return { parts, span: Math.max(0, at - space) }
  }
  const blockOf = (at: number): Block => {
    const own = crossOf(at)
    if (kids[at]!.length === 0) return { size: own, at: 0, placed: [[at, 0]] }
    const { parts, span } = stack(kids[at]!, gap * heightOf(at))
    const portIn = ({ member, top, block }: (typeof parts)[number]) => top + block.at + inPort(member)
    const nodeAt = (portIn(parts[0]!) + portIn(parts[parts.length - 1]!)) / 2 - outPort(at)
    const low = Math.min(0, nodeAt)
    return {
      size: Math.max(span, nodeAt + own) - low,
      at: nodeAt - low,
      placed: [
        [at, nodeAt - low],
        ...parts.flatMap(({ top, block }) =>
          block.placed.map(([member, offset]) => [member, offset + top - low] as const),
        ),
      ],
    }
  }
  const forest = stack(roots, gap * (1 + Math.max(0, ...roots.map(heightOf))))
  return {
    offsets: new Map(
      forest.parts.flatMap(({ top, block }) => block.placed.map(([member, offset]) => [member, offset + top])),
    ),
    extent: forest.span,
  }
}

function rowsCross(
  children: readonly GraphChild[],
  crossOf: (child: number) => number,
  gap: number,
): CrossPlan & { readonly totals: ReadonlyMap<number, number> } {
  const rows = new Map<number, number[]>()
  children.forEach(({ place }, at) => {
    if (!isHeading(place)) rows.set(place.rank, [...(rows.get(place.rank) ?? []), at])
  })
  const offsets = new Map<number, number>()
  const totals = new Map<number, number>()
  for (const [rank, members] of rows) {
    let at = 0
    for (const member of members) {
      offsets.set(member, at)
      at += crossOf(member) + gap
    }
    totals.set(rank, at - gap)
  }
  return { offsets, totals, extent: Math.max(0, ...totals.values()) }
}

export function graphBoxes(
  layout: Graph,
  children: readonly GraphChild[],
  edges: readonly GraphEdge[],
  plates: ReadonlyMap<NodeId, Size>,
  w: number | null,
  h: number | null,
  sizeOf: Sizer,
  within: Within,
): { readonly size: Size; readonly boxes: readonly Rect[] } {
  const axes = axesOf(layout.direction)
  const right = layout.direction === "right"
  const { padding, gap } = layout
  const [mainLead, mainTail, crossLead, crossTail] = right
    ? [padding.l, padding.r, padding.t, padding.b]
    : [padding.t, padding.b, padding.l, padding.r]
  const outerMain = right ? w : h
  const outerCross = right ? h : w
  const innerMain = outerMain === null ? null : Math.max(0, outerMain - mainLead - mainTail)
  const innerCross = outerCross === null ? null : Math.max(0, outerCross - crossLead - crossTail)
  const count = Math.max(1, layout.ranks?.length ?? 0, ...children.map(({ place }) => place.rank + spanOf(place)))
  const tracks: readonly Track[] = Array.from({ length: count }, (_, rank) => layout.ranks?.[rank] ?? "hug")
  const fillsMain = (child: GraphChild) => (right ? child.fills.w : child.fills.h)
  const fillsCross = (child: GraphChild) => (right ? child.fills.h : child.fills.w)
  const most = Math.max(
    1,
    ...tracks.map((_, rank) => children.filter(({ place }) => !isHeading(place) && place.rank === rank).length),
  )
  const share = innerCross === null ? null : Math.max(0, (innerCross - gap * (most - 1)) / most)
  const crossForced = children.map((child) => (!fillsCross(child) ? null : isHeading(child.place) ? crossLead : share))
  const sized = (at: number, main: number | null) => {
    const [forcedW, forcedH] = axes.forced(main, crossForced[at]!)
    return sizeOf(children[at]!.node, forcedW, forcedH)
  }
  const natural = children.map((_, at) => sized(at, null))
  const content = (rank: number) =>
    Math.max(
      0,
      ...children.flatMap(({ place }, at) =>
        place.rank === rank && spanOf(place) === 1 ? [axes.main(natural[at]!)] : [],
      ),
    )
  const fixed = tracks.map((track, rank) => (track === "hug" ? content(rank) : "px" in track ? track.px : null))
  const insides = (sizes: readonly Size[]) => children.map(({ node }, at) => within(node, sizes[at]!))
  const targetIn = (laid: readonly Laid[], sizes: readonly Size[]) => {
    const inside = insides(sizes)
    return (end: GraphEnd) => {
      const box = laid[end.child]!.box
      const inner = inside[end.child]!(end.target)
      return inner === undefined ? undefined : { ...inner, x: box.x + inner.x, y: box.y + inner.y }
    }
  }
  const plateIn = new Map<number, number>()
  for (const { line, ends } of edges) {
    const plate = plates.get(line)
    const ranks = ends.map((end) => children[end.child]!.place.rank)
    if (plate === undefined || Math.abs(ranks[0]! - ranks[1]!) !== 1) continue
    const gap = Math.min(ranks[0]!, ranks[1]!)
    plateIn.set(gap, Math.max(plateIn.get(gap) ?? 0, axes.main(plate)))
  }
  const roomFor = (gap: number, bends: number) => {
    const plate = plateIn.get(gap)
    return plate === undefined ? laneRoom(layout, bends) : labelRoom(layout, bends, plate)
  }
  const leastGaps =
    layout.arrange === "tree"
      ? Array.from({ length: count - 1 }, (_, gap) => roomFor(gap, 0))
      : (() => {
          const rows = rowsCross(children, (at) => axes.cross(natural[at]!), gap)
          const laid = children.map(({ place }, at) => ({
            place,
            box: axes.rect(0, rows.offsets.get(at) ?? 0, natural[at]!),
          }))
          const { bends } = routesOf(layout, laid, edges, targetIn(laid, natural))
          return Array.from({ length: count - 1 }, (_, gap) => roomFor(gap, bends[gap] ?? 0))
        })()
  const frs = sum(tracks.map((track) => (track !== "hug" && "fr" in track ? track.fr : 0)))
  const left = innerMain === null ? 0 : Math.max(0, innerMain - sum(fixed.map((size) => size ?? 0)) - sum(leastGaps))
  const sizes = tracks.map(
    (track, rank) =>
      fixed[rank] ?? (innerMain === null || frs === 0 ? content(rank) : (left * (track as { fr: number }).fr) / frs),
  )
  const gaps = innerMain !== null && frs === 0 ? widened(leastGaps, innerMain - sum(sizes)) : leastGaps
  const starts: number[] = []
  let running = mainLead
  sizes.forEach((size, rank) => {
    starts.push(running)
    running += size + (gaps[rank] ?? 0)
  })
  const spanSize = (rank: number, span: number) =>
    sum(sizes.slice(rank, rank + span)) + sum(gaps.slice(rank, rank + span - 1))
  const final = children.map((child, at) =>
    fillsMain(child) ? sized(at, spanSize(child.place.rank, spanOf(child.place))) : natural[at]!,
  )
  const crossSize = (at: number) => axes.cross(final[at]!)
  const inside = insides(final)
  const placedCross: CrossPlan =
    layout.arrange === "tree"
      ? treeCross(
          children,
          edges,
          crossSize,
          (end) => {
            const inner = inside[end.child]!(end.target)
            return inner === undefined ? crossSize(end.child) / 2 : axes.crossOf(spotOn(inner, end.site, end.along))
          },
          gap,
        )
      : rowsCross(children, crossSize, gap)
  const extent = innerCross ?? placedCross.extent
  const rowTotal = (rank: number) => placedCross.totals?.get(rank) ?? placedCross.extent
  const boxes = children.map(({ place }, at) => {
    const cross = isHeading(place)
      ? 0
      : crossLead + (extent - rowTotal(place.rank)) / 2 + (placedCross.offsets.get(at) ?? 0)
    return axes.rect(starts[place.rank] ?? mainLead, cross, final[at]!)
  })
  const mainTotal = mainLead + sum(sizes) + sum(gaps) + mainTail
  const crossTotal = crossLead + extent + crossTail
  const [frameW, frameH] = axes.forced(outerMain ?? mainTotal, outerCross ?? crossTotal)
  return { size: { w: frameW!, h: frameH! }, boxes }
}
