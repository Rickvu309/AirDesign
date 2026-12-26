import { span } from "../leap/beats.js"
import { clamp, mix, outBack, radians, smooth } from "../pose/numbers.js"
import type { Box, Piece } from "./pieces.js"

export type Times = {
  readonly press: number
  readonly arrives: number
  readonly falls: number
  readonly lands: number
}

export function timesOf(beats: number, whole = false): Times {
  const snapped = (share: number, least: number) => Math.max(least, Math.round(beats * share))
  if (beats < 8) return { press: beats * 0.2, arrives: beats * 0.42, falls: beats * 0.6, lands: beats * 0.84 }
  const press = snapped(whole && beats >= 12 ? 0.26 : 0.2, 2)
  const arrives = Math.max(press + 2, snapped(0.42, 4))
  const falls = Math.max(arrives + 1, snapped(0.64, 5))
  return { press, arrives, falls, lands: Math.max(falls + 1.5, Math.min(beats - 1.5, snapped(0.86, 7))) }
}

export type View = {
  readonly at: number
  readonly look: readonly [x: number, y: number, high: number]
  readonly far: number
  readonly az: number
  readonly el: number
}

const valuesOf = ({ look, far, az, el }: View) => [...look, Math.log(far), az, el]

export function through(views: readonly View[], time: number): Omit<View, "at"> {
  const values = views.map(valuesOf)
  const next = views.findIndex(({ at }) => at > time)
  const whole = next < 0 ? values.at(-1)! : next === 0 ? values[0]! : null
  const at = (from: number, to: number) => views[to]!.at - views[from]!.at
  const slope = (which: number, value: number) => {
    if (which === 0 || which === views.length - 1) return 0
    const before = (values[which]![value]! - values[which - 1]![value]!) / at(which - 1, which)
    const after = (values[which + 1]![value]! - values[which]![value]!) / at(which, which + 1)
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after)
  }
  const now =
    whole ??
    values[next]!.map((to, value) => {
      const from = values[next - 1]![value]!
      const long = at(next - 1, next)
      const t = (time - views[next - 1]!.at) / long
      const [start, end] = [slope(next - 1, value) * long, slope(next, value) * long]
      return mix(from, to, t * t * (3 - 2 * t)) + t * (1 - t) * ((1 - t) * start - t * end)
    })
  const [x, y, high, far, az, el] = now as [number, number, number, number, number, number]
  return { look: [x, y, high], far: Math.exp(far), az, el }
}

export const middleOf = ({ x, y, width, height }: Box): readonly [number, number] => [x + width / 2, y + height / 2]

export const holds = (box: Box, piece: Box): boolean => {
  const [x, y] = middleOf(piece)
  return x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height
}

export function around(boxes: readonly Box[]): Box {
  const [left, top] = [Math.min(...boxes.map(({ x }) => x)), Math.min(...boxes.map(({ y }) => y))]
  const right = Math.max(...boxes.map(({ x, width }) => x + width))
  const bottom = Math.max(...boxes.map(({ y, height }) => y + height))
  return { x: left, y: top, width: right - left, height: bottom - top }
}

const leastBars = 3
const mostCards = 80
const longer = 2.2
const alike = 0.04
const uneven = 0.05
const cardOverBar = 6
const widestBar = 200
const thickBar = 90

export type Stand = {
  readonly pivot: readonly [number, number]
  readonly along: 0 | 1
  readonly order: number
  readonly long: number
  readonly lean: number
}
export type Stands = ReadonlyMap<number, Stand>

const standing = (box: Box, along: 0 | 1, order: number, lean: number): Stand => ({
  pivot: along === 0 ? [box.x, box.y + box.height / 2] : [box.x + box.width / 2, box.y + box.height],
  along,
  order,
  long: along === 0 ? box.width : box.height,
  lean,
})

const fills = ({ cells, width, height }: Piece) => cells.length > 0.72 * width * height

function barsAlong(pieces: readonly Piece[], hero: Box, unit: number, along: 0 | 1): readonly number[] {
  const sidesOf = ({ x, y, width, height }: Box) =>
    along === 0 ? { long: width, short: height, foot: x } : { long: height, short: width, foot: y + height }
  const reach = Math.min(hero.width, hero.height)
  const able = [...pieces.keys()].filter((index) => {
    const { long, short } = sidesOf(pieces[index]!)
    const sized = short < widestBar * unit && short > 3 * unit && long < 0.8 * Math.max(hero.width, hero.height)
    return sized && holds(hero, pieces[index]!) && fills(pieces[index]!)
  })
  const groups = able.flatMap((first) => {
    const lead = sidesOf(pieces[first]!)
    if (lead.long < longer * lead.short || lead.long < 0.12 * reach) return []
    const group = able.filter((index) => {
      const { short, foot, long } = sidesOf(pieces[index]!)
      const near = Math.abs(short - lead.short) <= 3 * unit && Math.abs(foot - lead.foot) <= 4 * unit
      return near && long <= lead.long && pieces[index]!.deep === pieces[first]!.deep
    })
    const least = Math.min(...group.map((index) => sidesOf(pieces[index]!).long))
    const written = pieces.filter(({ under }) => group.includes(under)).length > 2 * group.length
    return group.length < leastBars || ((written || lead.short > thickBar * unit) && least > (1 - uneven) * lead.long)
      ? []
      : [group]
  })
  return groups.toSorted((a, b) => b.length - a.length)[0] ?? []
}

function barsIn(pieces: readonly Piece[], hero: Box, unit: number): Stands {
  const [rows, columns] = [barsAlong(pieces, hero, unit, 0), barsAlong(pieces, hero, unit, 1)]
  const along = rows.length >= columns.length ? 0 : 1
  const bars = along === 0 ? rows : columns
  return new Map(
    bars.toSorted(inRows(pieces)).map((index, order) => [index, standing(pieces[index]!, along, order, 90)]),
  )
}

export function cardsBy(pieces: readonly Piece[], one: Piece, unit: number): number[] {
  const near = (a: number, b: number) => Math.abs(a - b) <= alike * Math.max(a, b)
  return [...pieces.entries()]
    .filter(([, piece]) => {
      const { own, deep, width, height, whole } = piece
      const card =
        (own !== null || whole) &&
        deep === one.deep &&
        Math.min(width, height) > (width > 4 * height ? 26 : 60) * unit &&
        fills(piece)
      const size = (width * height) / one.width / one.height
      return card && size > 0.6 && size < 1.7 && (near(width, one.width) || near(height, one.height))
    })
    .map(([index]) => index)
}

const inRows = (pieces: readonly Piece[]) => (a: number, b: number) =>
  pieces[a]!.y - pieces[b]!.y || pieces[a]!.x - pieces[b]!.x

export function standsIn(pieces: readonly Piece[], hero: Box, unit: number): Stands {
  const bars = barsIn(pieces, hero, unit)
  const plates = [...pieces.entries()]
    .filter(([, piece]) => (piece.own !== null || piece.whole) && holds(hero, piece))
    .map(([index]) => index)
  const seen = new Set<number>()
  const groups = plates.flatMap((index) => {
    if (seen.has(index)) return []
    const group = cardsBy(pieces, pieces[index]!, unit).filter((at) => holds(hero, pieces[at]!))
    for (const each of group) seen.add(each)
    return group.length > 1 ? [group] : []
  })
  const [cards = []] = groups.toSorted((a, b) => b.length - a.length)
  const [bar] = [...bars.keys()].map((index) => pieces[index]!.cells.length)
  if (bar !== undefined && (cards.length < 2 || pieces[cards[0]!]!.cells.length < cardOverBar * bar)) return bars
  const first = cards.toSorted(inRows(pieces)).slice(0, mostCards)
  return new Map(first.map((index, order) => [index, standing(pieces[index]!, 1, order, 64)]))
}

type Tall = (piece: Piece, unit: number, main: boolean) => number

const strokeOf = ({ cells, width, height }: Piece) => Math.min(width, height, cells.length / (1.3 * (width + height)))

export const highOf: Tall = (piece, unit, main) => {
  const { width, height, own, deep } = piece
  const [short, long] = [Math.min(width, height), Math.max(width, height)]
  if (short < 3 * unit) return 1.4 * unit
  if (deep > 2 && long > 24 * unit) return 4 * unit
  const button = own !== null && deep < 2 && short < 80 * unit
  if (own !== null && deep < 2 && !button) return (short > 220 * unit ? 2.5 : 4) * unit
  if (button) return 8 * unit
  if (own === null && short < 90 * unit)
    return main ? Math.min(26 * unit, 0.6 * height) : Math.max(1.4 * unit, Math.min(16 * unit, strokeOf(piece)))
  if (long < 40 * unit) return Math.min(10 * unit, 0.62 * height)
  return 9 * unit
}

const rests = (since: number) => (since <= 0 ? 0 : outBack(span(since, 0, 0.7), 1.6))

export function risen(since: number, down: number): number {
  return Math.max(0, rests(since) * (1 - smooth(span(down, 0, 0.6))))
}

export function leaning(since: number, down: number, lean: number): number {
  const up = outBack(span(since, 0.1, 1), 1.1)
  if (down <= 0) return lean * up * radians
  const fall = clamp(down / 0.55)
  const bounce = down > 0.55 ? 5 * Math.exp(-(down - 0.55) * 9) * Math.abs(Math.sin((down - 0.55) * 13)) : 0
  return (lean * up * (1 - fall * fall) + bounce * (1 - smooth(span(down, 0.55, 0.95)))) * radians
}
