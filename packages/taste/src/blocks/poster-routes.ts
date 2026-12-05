import type { Point } from "@airdesign/doom"
import type { Kit } from "../parts/define-part.js"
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
    channelOverlap: kit.number("{layout.zonePoster.route.channelOverlap}"),
    crossing: kit.number("{layout.zonePoster.route.crossing}"),
    lengthScale: kit.number("{layout.zonePoster.route.lengthScale}"),
    bendScale: kit.number("{layout.zonePoster.route.bendScale}"),
    labelScale: kit.number("{layout.zonePoster.route.labelScale}"),
    labelGap: kit.number("{space.050}"),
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

function lanesOf(cards: readonly Rect[], room: Rect, clearance: number) {
  const lanes = (axis: "x" | "y", length: "w" | "h") =>
    [...new Set(cards.flatMap((box) => [box[axis], box[axis] + box[length]]))]
      .sort((a, b) => a - b)
      .flatMap((at) => [at - clearance, at + clearance, at - 2 * clearance, at + 2 * clearance])
      .filter((at) => at > room[axis] && at < room[axis] + room[length])
  return { x: lanes("x", "w"), y: lanes("y", "h") }
}

function candidates(
  from: Rect,
  to: Rect,
  lanes: ReturnType<typeof lanesOf>,
  keep: (route: Route) => void,
  { clearance, shares }: Routing,
) {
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

function overlap(a: Rect, b: Rect) {
  return meets(a.x, a.x + a.w, b.x, b.x + b.w) && meets(a.y, a.y + a.h, b.y, b.y + b.h)
}

const distance = ([a, b]: Segment) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)

export function posterRouter(cards: readonly Rect[], ink: readonly Rect[], room: Rect, kit: Kit) {
  const routing = routingOf(kit)
  const { lengthScale, bendScale, labelGap, labelScale, shares } = routing
  const lanes = lanesOf(cards, room, routing.clearance)
  const used: Segment[] = []
  const markers: Rect[] = []
  return (from: Rect, to: Rect, obstacles: readonly Rect[], label: { readonly w: number; readonly h: number }) => {
    let best: { readonly route: Route; readonly cost: number; readonly marker: Rect } | undefined
    const blocked = [...obstacles, ...markers, from, to]
    const crowded = [...ink, ...markers]
    candidates(
      from,
      to,
      lanes,
      (route) => {
        if (route.segments.some((segment) => blocked.some((box) => hits(segment, box)))) return
        const total = route.segments.reduce((sum, segment) => sum + distance(segment), 0)
        const crossings = route.segments.reduce(
          (sum, segment) => sum + used.reduce((more, other) => more + costOf(segment, other, routing), 0),
          0,
        )
        const base = total / lengthScale + route.segments.length / bendScale + crossings
        if (best !== undefined && base >= best.cost) return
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
                marker.x < room.x ||
                marker.x + marker.w > room.x + room.w ||
                marker.y < room.y ||
                marker.y + marker.h > room.y + room.h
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
    markers.push(best.marker)
    return { ...best.route, marker: best.marker }
  }
}
