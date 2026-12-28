import type { ShotTimes } from "@airdesign/film/layers"
import { filmTimeCopy as copy } from "@/copy/film-time-copy"

type Moment = ShotTimes["moments"][number]
type Happening = {
  readonly words: string
  readonly left: number
  readonly long: number
  readonly seen: number
  readonly layer: string | undefined
}
type Word = Omit<Happening, "left"> & { readonly at: number }

const letter = 6.6
const broad = 11.5
const isBroad = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Emoji_Presentation}]/u
const gap = 12
const longest = 26
const strays = 60
const most = 3

function thingOf({ said, name }: Moment): string | undefined {
  const own = said?.replace(/\s+/gu, " ")
  if (own !== undefined && own.length <= longest) return copy.quoted(own)
  const called = name?.replace(/ [A-Z]$/u, "").trim()
  return called === undefined || called === "" || called.length > longest ? undefined : called
}

const longOf = (words: string) => [...words].reduce((long, each) => long + (isBroad.test(each) ? broad : letter), 0)

function placed(words: readonly Word[], width: number): readonly Happening[] | null {
  const lefts: number[] = []
  for (const [index, { at }] of words.entries())
    lefts.push(index === 0 ? at : Math.max(at, lefts[index - 1]! + words[index - 1]!.long + gap))
  let edge = width
  for (let index = words.length - 1; index >= 0; index -= 1) {
    lefts[index] = Math.min(lefts[index]!, edge - words[index]!.long)
    edge = lefts[index]! - gap
  }
  const fits = words.every(({ at }, index) => lefts[index]! >= 0 && Math.abs(lefts[index]! - at) <= strays)
  return fits ? words.map(({ at: _, ...word }, index) => ({ ...word, left: lefts[index]! })) : null
}

export function happeningsIn(
  moments: readonly Moment[],
  width: number,
  placeOf: (beat: number) => number,
): readonly Happening[] {
  let words: readonly Word[] = []
  let shown: readonly Happening[] = []
  for (const moment of moments.toSorted((one, other) => other.weight - one.weight || one.at - other.at)) {
    if (words.length === most) break
    const said = copy.happens(moment.kind, thingOf(moment))
    if (said === undefined || (moment.weight === 0 && words.length > 0)) continue
    if (moment.kind !== "pressed" && words.some((each) => each.words === said)) continue
    const { at, seen, layer } = moment
    const word = { words: said, long: longOf(said), at: placeOf(at), seen, layer }
    const next = [...words, word].toSorted((one, other) => one.at - other.at || one.seen - other.seen)
    const fit = placed(next, width)
    if (fit !== null) [words, shown] = [next, fit]
  }
  return shown
}
