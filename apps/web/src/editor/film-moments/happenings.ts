import type { ShotTimes } from "@airdesign/film/layers"
import { filmMomentsCopy as copy } from "@/copy/film-moments-copy"
import { plainName } from "@/film-read/plain-name"

export type Moment = ShotTimes["moments"][number]
export type Row = {
  readonly index: number
  readonly row: 0 | 1
  readonly words: string
  readonly long: number
  readonly moment: Moment
}

const letter = 6.6
const broad = 11.5
const isBroad = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Emoji_Presentation}]/u
const gap = 12
const longest = 26
const strays = 60
const most = 5
const shared = 0.25
const nearly = 0.1

function thingOf({ said, name }: Moment): string | undefined {
  const own = said?.replace(/\s+/gu, " ")
  if (own !== undefined && own.length <= longest) return copy.quoted(own)
  const called = plainName(name)
  return called === undefined || called.length > longest ? undefined : called
}

export const longOf = (words: string) =>
  [...words].reduce((long, each) => long + (isBroad.test(each) ? broad : letter), 0)

const matter = (one: Row, other: Row) =>
  other.moment.weight - one.moment.weight || one.moment.at - other.moment.at || one.index - other.index

function crosses({ line: one }: Moment, { line: other }: Moment) {
  const both = Math.min(one.end, other.end) - Math.max(one.start, other.start)
  return both > Math.max(nearly, shared * Math.min(one.end - one.start, other.end - other.start))
}

const isTight = (one: Row, other: Row, pixels: number) => {
  const [first, next] = one.moment.line.start <= other.moment.line.start ? [one, other] : [other, one]
  return first.long + gap - (next.moment.line.start - first.moment.line.start) * pixels > strays / 2
}

export function rowsOf(moments: readonly Moment[], pixels: number): readonly Row[] {
  const rows: Row[] = []
  const all = moments.flatMap((moment, index): Row[] => {
    const { kind, said, name } = moment
    if (said === undefined && name === undefined && kind !== "back" && kind !== "closer") return []
    const words = copy.happens(kind, thingOf(moment))
    return [{ index, row: 0, words, long: longOf(words), moment }]
  })
  for (const [place, each] of all.toSorted(matter).entries()) {
    const free = ([0, 1] as const).filter((at) => rows.every((is) => is.row !== at || !crosses(is.moment, each.moment)))
    const roomy = free.find((at) => rows.every((is) => is.row !== at || !isTight(is, each, pixels)))
    const row = place < most ? (roomy ?? free[0]) : free[0]
    if (row !== undefined) rows.push({ ...each, row })
  }
  return rows.toSorted((one, other) => one.moment.line.start - other.moment.line.start || one.index - other.index)
}

export const happeningAt = (rows: readonly Row[], clock: (beat: number) => number, beat: number) =>
  rows
    .filter(({ moment: { line, seen } }) => clock(line.start) <= beat && beat <= Math.max(clock(line.end), clock(seen)))
    .toSorted(matter)[0]?.index

type PlaceOf = (beat: number) => number

function placed(words: readonly Row[], width: number, placeOf: PlaceOf): ReadonlyMap<number, number> | null {
  const lefts: number[] = []
  for (const [at, { moment }] of words.entries())
    lefts.push(Math.max(placeOf(moment.line.start), at === 0 ? 0 : lefts[at - 1]! + words[at - 1]!.long + gap))
  let edge = width
  for (let at = words.length - 1; at >= 0; at -= 1) {
    lefts[at] = Math.min(lefts[at]!, edge - words[at]!.long)
    edge = lefts[at]! - gap
  }
  const fits = words.every(({ moment: { line }, long }, at) => {
    const [from, to] = [placeOf(line.start), placeOf(line.end)]
    return lefts[at]! >= 0 && lefts[at]! >= from - strays && lefts[at]! <= Math.max(from + strays, to - long)
  })
  return fits ? new Map(words.map(({ index }, at) => [index, lefts[at]!])) : null
}

export function namesIn(rows: readonly Row[], width: number, placeOf: PlaceOf): ReadonlyMap<number, number> {
  const names = new Map<number, number>()
  const shown: Row[][] = [[], []]
  for (const each of rows.toSorted(matter)) {
    if (names.size === most) break
    const said = shown.flat().some(({ words }) => words === each.words)
    if (said && each.moment.kind !== "pressed") continue
    const next = rows.filter((row) => row === each || shown[each.row]!.includes(row))
    const fit = placed(next, width, placeOf)
    if (fit === null) continue
    shown[each.row] = next
    for (const [index, left] of fit) names.set(index, left)
  }
  return names
}
