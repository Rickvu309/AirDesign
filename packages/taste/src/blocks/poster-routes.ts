import type { Point } from "@airdesign/doom"
import { counts } from "../block-props.js"
import { fixedFacts } from "../fixed-facts.js"
import { drawBlock, type Child, type TemplateNode } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { badge, posterText, type PosterSizes } from "./poster-marks.js"
import type { Channel } from "./zone-links.js"

export type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Side = "l" | "r" | "t" | "b"
type Port = { readonly site: Side; readonly along: number; readonly at: Point }
type Segment = readonly [Point, Point]
type Route = {
  readonly start: Port
  readonly end: Port
  readonly channels: readonly Channel[]
  readonly segments: readonly Segment[]
}

const sides = ["r", "b", "l", "t"] as const
function routingOf(kit: Kit) {
  return {
    shares: [
      1 / 2,
      kit.number("{layout.zonePoster.port.third}"),
      kit.number("{layout.zonePoster.port.twoThirds}"),
      kit.number("{layout.zonePoster.port.far}"),
      kit.number("{layout.zonePoster.port.farEnd}"),
      kit.number("{layout.zonePoster.port.near}"),
      kit.number("{layout.zonePoster.port.nearEnd}"),
    ],
    clearance: kit.number("{layout.zonePoster.lineClearance}"),
    frameClear: kit.number("{layout.zonePoster.route.frameClear}"),
    gutterLeast: kit.number("{layout.zonePoster.route.gutterLeast}"),
    gutterStep: kit.number("{layout.zonePoster.route.gutterStep}"),
    channelOverlap: kit.number("{layout.zonePoster.route.channelOverlap}"),
    crossing: kit.number("{layout.zonePoster.route.crossing}"),
    lengthScale: kit.number("{layout.zonePoster.route.lengthScale}"),
    bendScale: kit.number("{layout.zonePoster.route.bendScale}"),
    labelScale: kit.number("{layout.zonePoster.route.labelScale}"),
    labelGap: kit.number("{space.050}"),
    endLeast: kit.number("{layout.zonePoster.route.endLeast}"),
    badgeShares: [
      fixedFacts.half,
      ...["third", "twoThirds", "quarter", "threeQuarters"].map((name) =>
        kit.number(`{layout.zonePoster.badge.${name}}`),
      ),
      0,
      1,
    ],
  }
}

type Routing = ReturnType<typeof routingOf>
const axisOf = (side: Side) => (side === "l" || side === "r" ? "x" : "y")
const sign = (side: Side) => (side === "r" || side === "b" ? 1 : -1)
const span = (from: number, to: number) => [Math.min(from, to), Math.max(from, to)] as const
const meets = (a: number, b: number, c: number, d: number) => Math.max(a, c) < Math.min(b, d)

function portsOf({ x, y, w, h }: Rect, shares: readonly number[]) {
  return sides.flatMap((site) =>
    shares.map((along): Port => ({
      site,
      along,
      at: {
        x: site === "l" ? x : site === "r" ? x + w : x + w * along,
        y: site === "t" ? y : site === "b" ? y + h : y + h * along,
      },
    })),
  )
}

function hits([from, to]: Segment, { x, y, w, h }: Rect) {
  if (from.y === to.y) return from.y > y && from.y < y + h && meets(...span(from.x, to.x), x, x + w)
  return from.x > x && from.x < x + w && meets(...span(from.y, to.y), y, y + h)
}

function costOf([a, b]: Segment, [c, d]: Segment, { clearance, channelOverlap, crossing }: Routing) {
  if (a.x === b.x && c.x === d.x)
    return Math.abs(a.x - c.x) < clearance && meets(...span(a.y, b.y), ...span(c.y, d.y)) ? channelOverlap : 0
  if (a.y === b.y && c.y === d.y)
    return Math.abs(a.y - c.y) < clearance && meets(...span(a.x, b.x), ...span(c.x, d.x)) ? channelOverlap : 0
  const [h, v]: readonly [Segment, Segment] =
    a.y === b.y
      ? [
          [a, b],
          [c, d],
        ]
      : [
          [c, d],
          [a, b],
        ]
  return meets(...span(h[0].x, h[1].x), v[0].x - 1, v[0].x + 1) &&
    meets(...span(v[0].y, v[1].y), h[0].y - 1, h[0].y + 1)
    ? crossing
    : 0
}

function lanesOf(
  cards: readonly Rect[],
  room: Rect,
  { clearance, frameClear, gutterLeast, gutterStep }: Routing,
  frames: readonly Rect[] = [],
  apart = false,
) {
  const lanes = (axis: "x" | "y", length: "w" | "h", boxes: readonly Rect[]) =>
    [...new Set(boxes.flatMap((box) => [box[axis], box[axis] + box[length]]))]
      .sort((a, b) => a - b)
      .flatMap((at) => [at - clearance, at + clearance, at - 2 * clearance, at + 2 * clearance])
      .filter((at) => at > room[axis] && at < room[axis] + room[length])
  if (frames.length === 0) return { x: lanes("x", "w", cards), y: lanes("y", "h", cards) }
  const sorted = frames.toSorted((a, b) => a.x - b.x)
  const middles = sorted.flatMap((frame, index) => {
    const next = sorted[index + 1]
    const edge = frame.x + frame.w
    return next === undefined || next.x - edge < gutterLeast
      ? []
      : (apart ? [-gutterStep, 0, gutterStep] : [0]).map((offset) => (edge + next.x) / 2 + offset)
  })
  return {
    x: [
      ...lanes(
        "x",
        "w",
        cards.filter((box) => !frames.includes(box)),
      ),
      ...middles,
    ].filter(
      (at) =>
        at > room.x &&
        at < room.x + room.w &&
        frames.every(({ x, w }) => Math.abs(at - x) >= frameClear && Math.abs(at - x - w) >= frameClear),
    ),
    y: lanes("y", "h", cards),
  }
}

function facing(from: Rect, to: Rect, keep: (route: Route) => void, { clearance }: Routing) {
  for (const axis of ["x", "y"] as const) {
    const cross = axis === "x" ? "y" : "x"
    const length = axis === "x" ? "w" : "h"
    const breadth = axis === "x" ? "h" : "w"
    const low = Math.max(from[cross], to[cross]) + clearance
    const high = Math.min(from[cross] + from[breadth], to[cross] + to[breadth]) - clearance
    if (low > high) continue
    const forward = to[axis] - (from[axis] + from[length]) >= clearance
    const backward = from[axis] - (to[axis] + to[length]) >= clearance
    if (!forward && !backward) continue
    const at = Math.round((low + high) / 2)
    const [out, back]: readonly [Side, Side] =
      axis === "x" ? (forward ? ["r", "l"] : ["l", "r"]) : forward ? ["b", "t"] : ["t", "b"]
    const port = (box: Rect, site: Side): Port => ({
      site,
      along: (at - box[cross]) / box[breadth],
      at: {
        [axis]: site === "r" || site === "b" ? box[axis] + box[length] : box[axis],
        [cross]: at,
      } as Point,
    })
    const start = port(from, out)
    const end = port(to, back)
    keep({
      start,
      end,
      channels: [{ axis, at: (start.at[axis] + end.at[axis]) / 2 }],
      segments: [[start.at, end.at]],
    })
  }
}

function candidates(
  from: Rect,
  to: Rect,
  lanes: ReturnType<typeof lanesOf>,
  keep: (route: Route) => void,
  routing: Routing,
) {
  const { clearance, shares } = routing
  facing(from, to, keep, routing)
  for (const start of portsOf(from, shares)) {
    const axis = axisOf(start.site)
    const cross = axis === "x" ? "y" : "x"
    for (const end of portsOf(to, shares)) {
      const a = start.at
      const b = end.at
      const toward = (at: number) => (at - a[axis]) * sign(start.site) >= clearance
      if (axisOf(end.site) !== axis) {
        if (!toward(b[axis]) || (a[cross] - b[cross]) * sign(end.site) < clearance) continue
        const turn = { ...a, [axis]: b[axis] }
        keep({
          start,
          end,
          channels: [
            { axis, at: b[axis] },
            { axis: cross, at: (a[cross] + b[cross]) / 2 },
          ],
          segments: [
            [a, turn],
            [turn, b],
          ],
        })
        continue
      }
      const mid = (a[axis] + b[axis]) / 2
      for (const at of [mid, ...lanes[axis]]) {
        if (!toward(at) || (at - b[axis]) * sign(end.site) < clearance) continue
        if (sign(start.site) === sign(end.site) && Math.abs(a[cross] - b[cross]) < clearance) continue
        const first = { ...a, [axis]: at }
        const last = { ...b, [axis]: at }
        keep({
          start,
          end,
          channels: [{ axis, at }],
          segments:
            a[cross] === b[cross]
              ? [[a, b]]
              : [
                  [a, first],
                  [first, last],
                  [last, b],
                ],
        })
        if (a[cross] === b[cross]) break
      }
    }
  }
}

function crossed([a, b]: Segment, [c, d]: Segment) {
  if ((a.x === b.x) === (c.x === d.x)) return false
  const [h, v] = a.y === b.y ? [[a, b] as const, [c, d] as const] : [[c, d] as const, [a, b] as const]
  const [left, right] = span(h[0].x, h[1].x)
  const [top, bottom] = span(v[0].y, v[1].y)
  return v[0].x > left && v[0].x < right && h[0].y > top && h[0].y < bottom
}

function overlap(a: Rect, b: Rect) {
  return meets(a.x, a.x + a.w, b.x, b.x + b.w) && meets(a.y, a.y + a.h, b.y, b.y + b.h)
}

const distance = ([a, b]: Segment) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)

export function posterRouter(
  cards: readonly Rect[],
  ink: readonly Rect[],
  room: Rect,
  kit: Kit,
  frames: readonly Rect[] = [],
  apart = false,
) {
  const plain = routingOf(kit)
  const routing = !apart ? plain : { ...plain, crossing: kit.number("{layout.zonePoster.route.crossingClear}") }
  const { lengthScale, bendScale, labelGap, labelScale, shares } = routing
  const lanes = lanesOf(cards, room, routing, frames, apart)
  const used: Segment[] = []
  const markers: Rect[] = []
  const outside = (marker: Rect) =>
    marker.x < room.x ||
    marker.x + marker.w > room.x + room.w ||
    marker.y < room.y ||
    marker.y + marker.h > room.y + room.h
  return (
    from: Rect,
    to: Rect,
    obstacles: readonly Rect[],
    label: { readonly w: number; readonly h: number },
    onLine = false,
    strict = true,
    clear = 0,
  ) => {
    let best: { readonly route: Route; readonly cost: number; readonly marker: Rect } | undefined
    const blocked = [...obstacles, ...markers, from, to]
    const crowded = [...ink, ...markers]
    candidates(
      from,
      to,
      lanes,
      (route) => {
        if (route.segments.some((segment) => blocked.some((box) => hits(segment, box)))) return
        const ends = [route.segments[0]!, route.segments.at(-1)!]
        if (strict && route.segments.length > 1 && ends.some((end) => distance(end) < routing.endLeast)) return
        const total = route.segments.reduce((sum, segment) => sum + distance(segment), 0)
        const crossings = route.segments.reduce(
          (sum, segment) => sum + used.reduce((more, other) => more + costOf(segment, other, routing), 0),
          0,
        )
        const base = total / lengthScale + route.segments.length / bendScale + crossings
        if (best !== undefined && base >= best.cost) return
        if (onLine) {
          const longest = Math.max(...route.segments.map(distance))
          for (const segment of route.segments) {
            const [a, b] = segment
            const length = distance(segment)
            const along = a.x === b.x ? label.h : label.w
            const room = length - along - 2 * routing.endLeast
            if (room < 0) continue
            for (const share of routing.badgeShares) {
              const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
              const shift = (share - 1 / 2) * room
              const unit = { x: Math.sign(b.x - a.x), y: Math.sign(b.y - a.y) }
              const marker = {
                x: middle.x + unit.x * shift - label.w / 2,
                y: middle.y + unit.y * shift - label.h / 2,
                ...label,
              }
              if (
                crowded.some((box) => overlap(marker, box)) ||
                [...used, ...route.segments.filter((other) => other !== segment)].some((other) =>
                  hits(other, marker),
                ) ||
                outside(marker)
              )
                continue
              const cost = base + (longest - length) / lengthScale + Math.abs(share - 1 / 2) / labelScale
              if (best === undefined || cost < best.cost) best = { route, cost, marker }
            }
          }
          return
        }
        let walked = 0
        for (const segment of route.segments) {
          const [a, b] = segment
          const length = distance(segment)
          for (const share of shares) {
            const x = a.x + (b.x - a.x) * share - label.w / 2
            const y = a.y + (b.y - a.y) * share - label.h / 2
            for (const edge of [-1, 1]) {
              const marker = {
                x: x + (a.x === b.x ? edge * (label.w / 2 + labelGap) : 0),
                y: y + (a.y === b.y ? edge * (label.h / 2 + labelGap) : 0),
                ...label,
              }
              if (
                crowded.some((box) => overlap(marker, box)) ||
                [...used, ...route.segments].some((segment) => hits(segment, marker)) ||
                outside(marker)
              )
                continue
              const cost = base + Math.abs((walked + share * length) / total - 1 / 2) / labelScale
              if (best === undefined || cost < best.cost) best = { route, cost, marker }
            }
          }
          walked += length
        }
      },
      routing,
    )
    if (best === undefined) return undefined
    used.push(...best.route.segments)
    const { marker } = best
    markers.push({ x: marker.x - clear, y: marker.y - clear, w: marker.w + 2 * clear, h: marker.h + 2 * clear })
    return { ...best.route, marker: best.marker }
  }
}

export type Boxed = { readonly at: Rect; readonly inside: readonly string[] }
type PosterLink = { readonly from: string; readonly to: string; readonly over: string }

const routeLimit = counts({ attempts: 3 })

export function routeLinks<L extends PosterLink>(
  {
    links,
    cards,
    boundaries,
    headings,
    room,
    keepClear = [],
    clearOfFrames = false,
    routeApart = false,
    numberOf,
    emphasised = [],
    faded = [],
    labelsOnLine = false,
    unlabelled,
    keyFor,
    refuse,
  }: {
    readonly faded?: readonly string[]
    readonly labelsOnLine?: boolean
    readonly unlabelled?: string
    readonly links: readonly L[]
    readonly cards: ReadonlyMap<string, Boxed>
    readonly boundaries: readonly Boxed[]
    readonly headings: readonly Rect[]
    readonly room: Rect
    readonly keepClear?: readonly Rect[]
    readonly clearOfFrames?: boolean
    readonly routeApart?: boolean
    readonly numberOf: (link: L) => number
    readonly emphasised?: readonly string[]
    readonly keyFor: (name: string) => string
    readonly refuse: (field: string, note: string) => never
  },
  kit: Kit,
  { badgeSide, rim, labelInset, badgeColors, text }: PosterSizes,
): { readonly arrows: readonly Child[]; readonly lanes: ReadonlyMap<string, readonly Channel[]> } {
  const cardBoxes = [...cards.values()].map(({ at }) => at)
  const zoneBoxes = boundaries.map(({ at }) => at)
  const rims = zoneBoxes.flatMap(({ x, y, w, h }) => [
    { x, y: y - rim, w, h: 2 * rim },
    { x, y: y + h - rim, w, h: 2 * rim },
    { x: x - rim, y, w: 2 * rim, h },
    { x: x + w - rim, y, w: 2 * rim, h },
  ])
  const lanes = new Map<string, readonly Channel[]>()
  const length = ({ from, to }: L) => {
    const start = cards.get(from)?.at
    const end = cards.get(to)?.at
    return start === undefined || end === undefined ? 0 : Math.abs(start.x - end.x) + Math.abs(start.y - end.y)
  }
  const plan = (order: readonly L[], onLine = true) => {
    const route = posterRouter(
      [...cardBoxes, ...zoneBoxes],
      [...cardBoxes, ...headings, ...rims, ...keepClear],
      room,
      kit,
      clearOfFrames ? zoneBoxes : [],
      routeApart,
    )
    const planned = order.map((link) => {
      const { from, to, over } = link
      const start = cards.get(from) ?? refuse("links", `${from} has no card`)
      const end = cards.get(to) ?? refuse("links", `${to} has no card`)
      const number = numberOf(link)
      const label = number > 0 ? `**${String(number)}**` : over
      const { w, h } = kit.labelSize(label, "caption")
      const obstacles = [
        ...[...cards.values()].filter((card) => card !== start && card !== end),
        ...boundaries.filter(({ inside }) => {
          const key = inside.at(-1)
          return key === undefined || (!start.inside.includes(key) && !end.inside.includes(key))
        }),
      ].map(({ at }) => at)
      const plate = kit.number("{space.100}")
      const silent = number === 0 && over.trim() === unlabelled
      const labelSize =
        number > 0
          ? { w: badgeSide, h: badgeSide }
          : silent
            ? { w: 0, h: 0 }
            : { w: Math.ceil(w) + labelInset, h: Math.ceil(h) + rim }
      const lineSize = number > 0 || silent ? labelSize : { w: Math.ceil(w) + 2 * plate, h: Math.ceil(h) + 2 * plate }
      const around = [...obstacles, ...headings]
      const routed =
        ((number > 0 || labelsOnLine) && onLine
          ? route(start.at, end.at, around, lineSize, true, true, number > 0 || silent ? 0 : plate)
          : undefined) ??
        route(start.at, end.at, around, labelSize) ??
        route(start.at, end.at, around, labelSize, false, false)
      return { link, label, number, routed, silent }
    })
    return planned
  }
  const byLength = links.toSorted((a, b) => (routeApart ? length(a) - length(b) : length(b) - length(a)))
  const settled = (onLine: boolean) => {
    let order = byLength
    let planned = plan(order, onLine)
    for (let attempt = 0; attempt < routeLimit.attempts; attempt += 1) {
      const failed = planned.find(({ routed }) => routed === undefined)
      if (failed === undefined) break
      order = [failed.link, ...order.filter((link) => link !== failed.link)]
      planned = plan(order, onLine)
    }
    return planned
  }
  const crossingsOf = (planned: ReturnType<typeof settled>) => {
    const routes = planned.map(({ routed }) => routed?.segments ?? [])
    return routes.reduce(
      (sum, segments, at) =>
        sum +
        routes
          .slice(at + 1)
          .flat()
          .reduce((more, other) => more + segments.filter((segment) => crossed(segment, other)).length, 0),
      routes.some((segments) => segments.length === 0) ? Infinity : 0,
    )
  }
  const onLine = settled(true)
  const beside = crossingsOf(onLine) === 0 ? onLine : settled(false)
  const planned = crossingsOf(beside) < crossingsOf(onLine) ? beside : onLine
  const arrows = planned.flatMap(({ link: { from, to }, label, number, routed, silent }) => {
    if (routed === undefined) return refuse("links", `no two-bend gutter route from ${from} to ${to}`)
    const name = `${keyFor(from)} to ${keyFor(to)}`
    const share = labelsOnLine && number === 0 && !silent ? shareAt(routed.segments, routed.marker) : undefined
    const carried = share !== undefined
    const arrow = kit.part("arrow", {
      name,
      from: keyFor(from),
      to: keyFor(to),
      ...(carried ? { label } : {}),
      ...(emphasised.some((each, at) => each === to && emphasised[at - 1] === from) ? { emphasis: "emphasised" } : {}),
    })
    const geometry = arrow.props?.geometry
    if (
      typeof geometry !== "object" ||
      geometry.kind !== "line" ||
      !("start" in geometry) ||
      typeof geometry.start !== "object" ||
      !("node" in geometry.start) ||
      typeof geometry.end !== "object" ||
      !("node" in geometry.end)
    )
      throw new Error("A poster link needs attached line geometry")
    lanes.set(name, routed.channels)
    const stroke = typeof arrow.props?.stroke === "object" ? arrow.props.stroke : undefined
    const node: TemplateNode = {
      type: arrow.type,
      name,
      props: {
        ...arrow.props,
        geometry: {
          ...geometry,
          start: { ...geometry.start, site: routed.start.site, along: routed.start.along },
          end: { ...geometry.end, site: routed.end.site, along: routed.end.along },
          channels: routed.channels,
          ...(share === undefined ? {} : { labelAt: share }),
        },
        ...(stroke !== undefined && (faded.includes(from) || faded.includes(to))
          ? { stroke: { ...stroke, dash: "dash" } }
          : {}),
      },
    }
    if (carried || silent) return [drawBlock(node)]
    const mark =
      number > 0
        ? badge(`${name} step ${String(number)}`, number, routed.marker, badgeColors, text)
        : posterText(`${name} protocol`, label, routed.marker, { center: true, size: text })
    return [drawBlock(node), mark]
  })
  return { arrows, lanes }
}

function shareAt(segments: readonly Segment[], marker: Rect): number | undefined {
  const centre = { x: marker.x + marker.w / 2, y: marker.y + marker.h / 2 }
  const total = segments.reduce((sum, segment) => sum + distance(segment), 0)
  let walked = 0
  for (const segment of segments) {
    const [a, b] = segment
    const length = distance(segment)
    const along = a.x === b.x ? Math.abs(centre.y - a.y) : Math.abs(centre.x - a.x)
    const on = a.x === b.x ? Math.abs(centre.x - a.x) < 1 : Math.abs(centre.y - a.y) < 1
    if (on && along <= length) return (walked + along) / total
    walked += length
  }
  return undefined
}
