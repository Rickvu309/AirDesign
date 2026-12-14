import type { Point } from "@airdesign/doom"
import type { Kit } from "../../parts/index.js"
import type { ZoneLink } from "./zone-links.js"
import { type SheetGroup, type SheetRoute, wordsWidth } from "./zone-poster-bands.js"

export type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export type Segment = readonly [Point, Point]

export const span = (from: number, to: number) => [Math.min(from, to), Math.max(from, to)] as const

export const meets = (a: number, b: number, c: number, d: number) => Math.max(a, c) < Math.min(b, d)

export function hits([from, to]: Segment, { x, y, w, h }: Rect) {
  if (from.y === to.y) return from.y > y && from.y < y + h && meets(...span(from.x, to.x), x, x + w)
  return from.x > x && from.x < x + w && meets(...span(from.y, to.y), y, y + h)
}

export function crossed([a, b]: Segment, [c, d]: Segment) {
  if ((a.x === b.x) === (c.x === d.x)) return false
  const [h, v] = a.y === b.y ? [[a, b] as const, [c, d] as const] : [[c, d] as const, [a, b] as const]
  const [left, right] = span(h[0].x, h[1].x)
  const [top, bottom] = span(v[0].y, v[1].y)
  return v[0].x > left && v[0].x < right && h[0].y > top && h[0].y < bottom
}

export function overlap(a: Rect, b: Rect) {
  return meets(a.x, a.x + a.w, b.x, b.x + b.w) && meets(a.y, a.y + a.h, b.y, b.y + b.h)
}

export const distance = ([a, b]: Segment) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)

export function shareAt(segments: readonly Segment[], marker: Rect): number | undefined {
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

export type Spot = {
  readonly key: string
  readonly x: number
  readonly y: number
  readonly side: number
  readonly width: number
  readonly stack: number
  readonly column: number
  readonly row: number
  readonly words: Rect
}

type Way = "right" | "left" | "down" | "up"
type Leg = {
  readonly link: ZoneLink
  readonly a: Spot
  readonly b: Spot
  readonly way: Way
  readonly corner?: "t" | "b"
}
const outOf = { right: "r", left: "l", down: "b", up: "t" } as const
const intoOf = { right: "l", left: "r", down: "t", up: "b" } as const

export function sheetRoutes(
  kit: Kit,
  {
    links,
    spots,
    lit,
    numbers = [],
    offline,
    groups,
  }: {
    readonly links: readonly ZoneLink[]
    readonly spots: ReadonlyMap<string, Spot>
    readonly lit: readonly string[]
    readonly numbers?: readonly string[]
    readonly offline: ReadonlySet<string>
    readonly groups: readonly SheetGroup[]
  },
): readonly SheetRoute[] {
  const clear = kit.number("{space.200}")
  const apart = kit.number("{space.300}")
  const tall = Math.ceil(kit.labelSize("**Hg**", "caption").h)
  const shining = new Set(lit)
  const legs: Leg[] = links.flatMap((link) => {
    const [a, b] = [spots.get(link.from.trim()), spots.get(link.to.trim())]
    if (a === undefined || b === undefined) return []
    const way: Way = a.column === b.column ? (b.row > a.row ? "down" : "up") : b.column > a.column ? "right" : "left"
    return [{ link, a, b, way }]
  })
  const sharing = (leg: Leg) =>
    legs.filter((each) => each.a === leg.a && each.way === leg.way && each.b.row !== each.a.row).length > 1 ||
    legs.some((each) => each !== leg && each.a === leg.a && each.way === leg.way && each.b.row === each.a.row)
  const blocks = (x: number, low: number, high: number, own: Spot) =>
    [...spots.values()].some(
      (spot) =>
        (spot !== own &&
          spot.x - spot.side / 2 < x &&
          spot.x + spot.side / 2 > x &&
          meets(low, high, spot.y, spot.y + spot.side)) ||
        (spot.words.x < x &&
          spot.words.x + spot.words.w > x &&
          meets(low, high, spot.words.y, spot.words.y + spot.words.h)),
    )
  const cornered = legs.map((leg): Leg => {
    if (leg.way !== "right" && leg.way !== "left") return leg
    const { a, b } = leg
    if (b.row === a.row || !sharing(leg)) return leg
    const up = b.y + b.side / 2 < a.y
    const site = up ? "t" : "b"
    const target = b.y + b.side / 2
    const [low, high] = up ? [target, a.y] : [a.y + a.side, target]
    const upright = legs.some((each) => each.a === a && each.way === (up ? "up" : "down"))
    return upright || blocks(a.x, low, high, a) ? leg : { ...leg, corner: site }
  })
  const ports = new Map<string, Leg[]>()
  const portOf = (spot: Spot, site: string) => `${spot.key}\n${site}`
  const outSite = (leg: Leg) => leg.corner ?? outOf[leg.way]
  for (const leg of cornered) {
    for (const key of [portOf(leg.a, outSite(leg)), portOf(leg.b, intoOf[leg.way])])
      ports.set(key, [...(ports.get(key) ?? []), leg])
  }
  const alongOf = (leg: Leg, end: "a" | "b") => {
    const spot = leg[end]
    if (end === "a" && leg.corner !== undefined) return 1 / 2
    const list = ports.get(portOf(spot, end === "a" ? outSite(leg) : intoOf[leg.way]))!
    const other = (each: Leg) => (end === "a" ? each.b : each.a)
    const sorted = list.toSorted((one, two) => other(one).y - other(two).y || other(one).x - other(two).x)
    const count = sorted.length
    if (count === 1) return 1 / 2
    const spread = kit.number("{layout.zonePoster.port.nearEnd}") - 1 / 2
    const level = sorted.findIndex(
      (each) => Math.abs(other(each).y + other(each).side / 2 - (spot.y + spot.side / 2)) < 1,
    )
    const anchor =
      level >= 0 ? level : sorted.findIndex((each) => shining.has(`${each.link.from.trim()}\n${each.link.to.trim()}`))
    const middle = anchor < 0 ? (count - 1) / 2 : anchor
    const step = Math.min(spread, spread / Math.max(middle, count - 1 - middle))
    return 1 / 2 + (sorted.indexOf(leg) - middle) * step
  }
  const outlines = groups.filter(({ look }) => look !== "field")
  const used: {
    readonly x: number
    readonly low: number
    readonly high: number
    readonly from: string
    readonly to: string
  }[] = []
  const clipped = (start: number, end: number, y: number, lines: number) => {
    const [low, high] = span(start, end)
    const cuts = [
      ...groups
        .filter(({ box }) => y > box.y - tall && y < box.y + box.h + tall)
        .flatMap(({ box }) => [box.x, box.x + box.w]),
      ...used
        .filter((each) =>
          meets(
            y - lines * tall - kit.number("{space.075}"),
            y + tall + kit.number("{space.075}"),
            each.low,
            each.high,
          ),
        )
        .map(({ x }) => x),
    ]
      .filter((at) => at > low + clear && at < high - clear)
      .toSorted((one, two) => one - two)
    const stops = [low, ...cuts, high]
    const [left, right] = stops
      .slice(1)
      .map((at, index) => [stops[index]!, at] as const)
      .toSorted((one, two) => two[1] - two[0] - (one[1] - one[0]))[0]!
    return { x: (left + right) / 2, room: Math.max(0, right - left - clear) }
  }
  const edge = (column: number, right: boolean, low: number, high: number) => {
    const placed = [...spots.values()].filter((spot) => spot.column === column)
    const reach = placed.flatMap(({ x, side, words }) => [
      x + ((right ? 1 : -1) * side) / 2,
      ...(meets(low, high, words.y, words.y + words.h) ? [right ? words.x + words.w : words.x] : []),
    ])
    const keys = new Set(placed.map(({ key }) => key))
    const boxes = outlines
      .filter(({ members }) => members.every((key) => keys.has(key)))
      .map(({ box }) => (right ? box.x + box.w : box.x))
    const all = [...reach, ...boxes]
    return right ? Math.max(...all) : Math.min(...all)
  }
  const segments = new Map<Leg, readonly [number, number, number]>()
  const placed = cornered.map((leg): SheetRoute => {
    const { link, a, b, way } = leg
    const look =
      offline.has(link.from.trim()) || offline.has(link.to.trim())
        ? "failed"
        : shining.has(`${link.from.trim()}\n${link.to.trim()}`)
          ? "lit"
          : "plain"
    const says = link.says?.trim() ?? ""
    const [first, ...rest] = link.over.trim().split("\n")
    const does = says === "" && rest.length > 0 ? first! : says
    const over = says === "" && rest.length > 0 ? rest.join(" ") : link.over.trim().replaceAll("\n", " ")
    const order = numbers.indexOf(`${link.from.trim()}\n${link.to.trim()}`)
    const base = {
      from: a.key,
      to: b.key,
      look,
      does,
      over,
      direction: way,
      ...(order < 0 ? {} : { number: order + 1 }),
    } as const
    if (way === "down" || way === "up") {
      const down = way === "down"
      const under = (spot: Spot) => spot.words.y > spot.y && Math.abs(spot.words.x + spot.words.w / 2 - spot.x) < 1
      const start = down ? (under(a) ? a.words.y + a.words.h : a.y + a.side) : a.y
      const end = down ? b.y : under(b) ? b.words.y + b.words.h : b.y + b.side
      return {
        ...base,
        along: [1 / 2, 1 / 2],
        ends: down ? [under(a) ? `${a.key} words` : a.key, b.key] : [a.key, under(b) ? `${b.key} words` : b.key],
        words: { x: a.x + clear, y: (start + end) / 2, side: "right" },
      }
    }
    const right = way === "right"
    const along = [alongOf(leg, "a"), alongOf(leg, "b")] as const
    const y0 = a.y + along[0] * a.side
    const y1 = b.y + along[1] * b.side
    const x0 = a.x + ((right ? 1 : -1) * a.side) / 2
    const x1 = b.x - ((right ? 1 : -1) * b.side) / 2
    const fans = (ports.get(portOf(a, outOf[way])) ?? []).length > 1
    if (leg.corner !== undefined) {
      segments.set(leg, [a.x, x1, y1])
      const [low, high] = span(leg.corner === "t" ? a.y : a.y + a.side, y1)
      used.push({ x: a.x, low, high, from: portOf(a, leg.corner), to: portOf(b, intoOf[way]) })
      return {
        ...base,
        direction: `${leg.corner === "t" ? "up" : "down"}-${way}` as const,
        along,
        words: { x: a.x, y: y1, side: "center" },
      }
    }
    if (Math.abs(y0 - y1) < 1) {
      segments.set(leg, [x0, x1, y0])
      return { ...base, along, words: { x: x0, y: y0, side: "center" } }
    }
    const [low, high] = span(y0, y1)
    const before = b.column + (right ? -1 : 1)
    const near = edge(before, right, low, high) + (right ? apart : -apart)
    const far = edge(b.column, !right, low, high) + (right ? -apart : apart)
    let x = fans ? near : far
    const from = portOf(a, outOf[way])
    const to = portOf(b, intoOf[way])
    const towards = (fans ? 1 : -1) * (right ? 1 : -1)
    while (
      used.some(
        (each) =>
          Math.abs(each.x - x) < apart && meets(low, high, each.low, each.high) && each.from !== from && each.to !== to,
      )
    )
      x += towards * apart
    used.push({ x, low, high, from, to })
    const [s, e, y] = fans ? [x, x1, y1] : [x0, x, y0]
    segments.set(leg, [s, e, y])
    return { ...base, along, channel: x, words: { x: s, y, side: "center" } }
  })
  const routes = placed.map((route, at) => {
    const segment = segments.get(cornered[at]!)
    if (segment === undefined) return route
    const [s, e, y] = segment
    const wide = Math.max(wordsWidth(kit, [route.does], true), wordsWidth(kit, [route.over]))
    const single = clipped(s, e, y, 1)
    return { ...route, words: { ...(single.room >= wide ? single : clipped(s, e, y, 2)), y, side: "center" as const } }
  })
  return [...routes.filter(({ look }) => look !== "lit"), ...routes.filter(({ look }) => look === "lit")]
}
