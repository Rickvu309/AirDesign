import type { Pair, Thing } from "./split-pairs.js"

const oneLine = 0.3
const besideThem = 0.004
const inStep = 0.6
const rowsAround = 0.1
const level = 0.2

const isWritten = ({ sort }: Thing) => sort === "words" || sort === "picture"
export const hasLetters = ({ text }: Pick<Thing, "text">) => /\p{L}{2}/u.test(text)

const middleOf = ({ box }: Thing) => box.y + box.h / 2

function onLine({ box: a }: Thing, { box: b }: Thing): boolean {
  return Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > oneLine * Math.min(a.h, b.h)
}

export function inColumn({ box: a, sort }: Thing, { box: b, sort: other }: Thing): boolean {
  const off = [a.x - b.x, a.x + a.w - b.x - b.w, a.x + a.w / 2 - b.x - b.w / 2]
  return sort === other && off.some((each) => Math.abs(each) < besideThem)
}

function once<Value>(make: (thing: Thing) => Value): (thing: Thing) => Value {
  const known = new Map<Thing, Value>()
  return (thing) => {
    if (!known.has(thing)) known.set(thing, make(thing))
    return known.get(thing)!
  }
}

export type Lines = {
  readonly column: (thing: Thing) => readonly Thing[]
  readonly mates: (thing: Thing) => readonly Thing[]
  readonly around: (thing: Thing) => readonly (Thing | undefined)[]
}

function linesIn(things: readonly Thing[]): Lines {
  const written = things.filter(isWritten)
  const column = once((thing) => written.filter((each) => inColumn(thing, each)))
  const pace = new Map<Thing, Map<Thing, boolean>>()
  const walks = (one: Thing, other: Thing) => {
    const [own, its] = [column(one), column(other)]
    const [first, second] = [own[0]!, its[0]!]
    const known = pace.get(first)?.get(second)
    if (known !== undefined) return known
    const steps = own.flatMap((each) => {
      const at = its.find((mate) => onLine(each, mate))
      return at === undefined ? [] : [(middleOf(at) - middleOf(each)) / Math.min(at.box.h, each.box.h)]
    })
    const usual = steps.toSorted((a, b) => a - b)[Math.floor(steps.length / 2)] ?? 0
    const beside = steps.filter((each) => Math.abs(each - usual) < level).length
    const found = beside >= inStep * Math.min(own.length, its.length)
    pace.set(first, (pace.get(first) ?? new Map<Thing, boolean>()).set(second, found))
    return found
  }
  return {
    column,
    mates: once((thing) => written.filter((each) => each !== thing && onLine(thing, each) && walks(thing, each))),
    around: once((thing) => {
      const row = column(thing).toSorted((a, b) => a.box.y - b.box.y)
      const at = row.indexOf(thing)
      return [row[at - 1], row[at + 1]]
    }),
  }
}

export type Rows = ReturnType<typeof rowsOf>

export function rowsOf(now: readonly Thing[], was: readonly Thing[]) {
  const [fresh, old] = [linesIn(now), linesIn(was)]
  const count = (things: readonly Thing[]) => {
    const found = new Map<string, number>()
    for (const { sort, text } of things) if (sort === "words") found.set(text, (found.get(text) ?? 0) + 1)
    return found
  }
  const [inNow, inWas] = [count(now), count(was)]
  const rare = (text: string) => 1 / Math.max(1, (inNow.get(text) ?? 0) * (inWas.get(text) ?? 0))
  const wordsOf = (things: readonly Thing[]) =>
    new Set(things.flatMap(({ sort, text }) => (sort === "words" ? [text] : [])))
  const [saidNow, saidWas] = [once((a) => wordsOf(fresh.mates(a))), once((b) => wordsOf(old.mates(b)))]
  const inCommon = (a: Thing | undefined, b: Thing | undefined, own: boolean) => {
    if (a === undefined || b === undefined) return a === b ? 1 : 0
    const its = saidWas(b)
    const same = [...saidNow(a)].reduce((sum, text) => sum + (its.has(text) ? rare(text) : 0), 0)
    return same + (own && a.text === b.text ? rare(a.text) : 0)
  }
  const varied = (lines: Lines) =>
    once((thing) => {
      const own = lines.column(thing)
      return new Set(own.map(({ text }) => text)).size / own.length - thing.box.x * besideThem
    })
  const [variedNow, variedWas] = [varied(fresh), varied(old)]
  const names = (pair: Pair) => Math.min(variedNow(pair.now), variedWas(pair.was)) ** 2
  return {
    fresh,
    old,
    alike: (a: Thing, b: Thing) => {
      const [[above, below], [over, under]] = [fresh.around(a), old.around(b)]
      return inCommon(a, b, false) + rowsAround * (inCommon(above, over, true) + inCommon(below, under, true))
    },
    settled: (pairs: readonly Pair[]) => {
      const [byNow, byWas] = [
        new Map(pairs.map((each) => [each.now, each])),
        new Map(pairs.map((each) => [each.was, each])),
      ]
      return pairs.filter((pair) => {
        let votes = names(pair)
        const [mine, its] = [fresh.mates(pair.now), old.mates(pair.was)]
        for (const each of new Set([...mine.map((at) => byNow.get(at)), ...its.map((at) => byWas.get(at))])) {
          if (each === undefined) continue
          const together = mine.includes(each.now) && its.includes(each.was)
          const seat = its.includes(each.was)
            ? fresh.mates(each.now).some((at) => inColumn(at, pair.was))
            : old.mates(each.was).some((at) => inColumn(at, pair.now))
          votes += together ? names(each) : seat ? -names(each) : 0
        }
        return votes > 0
      })
    },
    elsewhere: (pairs: readonly Pair[]) => {
      const [byNow, byWas] = [
        new Map(pairs.map((each) => [each.now, each])),
        new Map(pairs.map((each) => [each.was, each])),
      ]
      const best = (each: Thing, mates: readonly Thing[], known: ReadonlyMap<Thing, Pair>) =>
        mates
          .flatMap((at) => known.get(at) ?? [])
          .toSorted(
            (a, b) => names(b) - names(a) || Math.abs(a.now.box.x - each.box.x) - Math.abs(b.now.box.x - each.box.x),
          )[0]
      const [ofNow, ofWas] = [once((a) => best(a, fresh.mates(a), byNow)), once((b) => best(b, old.mates(b), byWas))]
      return (a: Thing, b: Thing) => {
        const [mine, its] = [ofNow(a), ofWas(b)]
        return (mine !== undefined && !onLine(b, mine.was)) || (its !== undefined && !onLine(a, its.now))
      }
    },
  }
}
