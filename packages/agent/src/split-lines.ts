import type { Pair, Thing } from "./split-pairs.js"
import { stillIn } from "./split-still.js"
import { hasLetters, isName, isWritten, onLine, type Unit, sharedGrids } from "./split-units.js"

const besideThem = 0.004
const inStep = 0.6
const rowsAround = 0.1
const level = 0.2
const sameHeight = 0.6
const numbered = 0.6
const known = 0.5
const evenly = 0.05

const middleOf = ({ box }: Thing) => box.y + box.h / 2

function inColumn({ box: a }: Thing, { box: b }: Thing, across = 0): boolean {
  const off = [a.x - b.x, a.x + a.w - b.x - b.w, a.x + a.w / 2 - b.x - b.w / 2]
  return off.some((each) => Math.abs(each - across) < besideThem)
}

function once<Value>(make: (thing: Thing) => Value): (thing: Thing) => Value {
  const known = new Map<Thing, Value>()
  return (thing) => {
    if (!known.has(thing)) known.set(thing, make(thing))
    return known.get(thing)!
  }
}

export type Lines = {
  readonly unitOf: (thing: Thing) => Unit | undefined
  readonly together: (one: Thing, other: Thing) => boolean
  readonly column: (thing: Thing) => readonly Thing[]
  readonly mates: (thing: Thing) => readonly Thing[]
  readonly around: (thing: Thing) => readonly (Thing | undefined)[]
}

function inSeat(a: Thing, mine: Unit | undefined, b: Thing, its: Unit | undefined): boolean {
  if (mine === undefined || its === undefined) return inColumn(a, b)
  const across = mine.beside || its.beside ? mine.x - its.x : 0
  const down = a.box.y - mine.y - (b.box.y - its.y)
  return inColumn(a, b, across) && Math.abs(down) < sameHeight * Math.max(a.box.h, b.box.h)
}

function linesIn(things: readonly Thing[], units: ReadonlyMap<Thing, Unit>): Lines {
  const written = things.filter(isWritten)
  const unitOf = (thing: Thing) => units.get(thing)
  const free = written.filter((each) => !units.has(each))
  const column = once((thing) => {
    const own = unitOf(thing)
    return written.filter(
      (each) =>
        each.sort === thing.sort &&
        (unitOf(each) === undefined) === (own === undefined) &&
        inSeat(thing, own, each, unitOf(each)),
    )
  })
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
  const mates = once(
    (thing) =>
      unitOf(thing)?.members.filter((each) => each !== thing) ??
      free.filter((each) => each !== thing && onLine(thing, each) && walks(thing, each)),
  )
  return {
    unitOf,
    together: (one, other) => {
      const [own, its] = [unitOf(one), unitOf(other)]
      return own === undefined && its === undefined ? onLine(one, other) : own?.members === its?.members
    },
    column,
    mates,
    around: once((thing) => {
      const row = column(thing).toSorted((a, b) => a.box.y - b.box.y || a.box.x - b.box.x)
      const at = row.indexOf(thing)
      return [row[at - 1], row[at + 1]]
    }),
  }
}

function twinsOf(now: readonly Thing[], was: readonly Thing[]): ReadonlyMap<Thing, Thing> {
  const only = (things: readonly Thing[]) => {
    const found = new Map<string, Thing | undefined>()
    for (const each of things)
      if (each.sort === "words" && isName(each.text)) found.set(each.text, found.has(each.text) ? undefined : each)
    return found
  }
  const [fresh, old] = [only(now), only(was)]
  return new Map(
    [...fresh].flatMap(([text, a]) => {
      const b = old.get(text)
      return a === undefined || b === undefined ? [] : [[a, b] as const, [b, a] as const]
    }),
  )
}

export type Rows = ReturnType<typeof rowsOf>

export function rowsOf(now: readonly Thing[], was: readonly Thing[]) {
  const twins = twinsOf(now, was)
  const [unitNow, unitWas] = sharedGrids([now, was], twins)
  const [fresh, old] = [linesIn(now, unitNow), linesIn(was, unitWas)]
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
  const seated = (a: Thing, b: Thing) => inSeat(a, fresh.unitOf(a), b, old.unitOf(b))
  const heldBy = (lines: Lines, things: readonly Thing[]) => [
    ...new Set(things.flatMap((each) => (lines.unitOf(each) === undefined ? [] : [lines.unitOf(each)!.members]))),
  ]
  const isStrange = ({ now: a, was: b }: Pair) => (twins.get(a) ?? b) !== b || (twins.get(b) ?? a) !== a
  const joinedUnits = () => {
    const theirs = heldBy(old, was)
    const found = heldBy(fresh, now).flatMap((mine) =>
      theirs.flatMap((its) => {
        const seats = mine.flatMap((a) => {
          const b = its.find((each) => seated(a, each))
          return b === undefined ? [] : [{ now: a, was: b }]
        })
        const same = seats.filter((pair) => pair.now.text !== "" && pair.now.text === pair.was.text)
        const worth = same.reduce(
          (sum, { now: { text } }) => sum + rare(text) * (hasLetters({ text }) ? 1 : numbered),
          0,
        )
        const strange = seats.filter(isStrange)
        return worth < known || strange.length >= same.length ? [] : [{ mine, its, seats, worth }]
      }),
    )
    const taken = new Set<readonly Thing[]>()
    return found
      .toSorted((a, b) => b.worth - a.worth)
      .filter(({ mine, its }) => {
        const free = !taken.has(mine) && !taken.has(its)
        if (free) taken.add(mine).add(its)
        return free
      })
  }
  const joins = joinedUnits()
  const joinOf = new Map(joins.flatMap(({ mine, its }) => [[mine, its] as const, [its, mine] as const]))
  return {
    fresh,
    old,
    seated,
    twins: new Map(now.flatMap((a) => (twins.has(a) ? [[a, twins.get(a)!] as const] : []))),
    still: stillIn(now, was),
    joined: joins.flatMap(({ seats }) => seats.filter((pair) => !isStrange(pair))),
    alike: (a: Thing, b: Thing) => {
      const [[above, below], [over, under]] = [fresh.around(a), old.around(b)]
      return inCommon(a, b, false) + rowsAround * (inCommon(above, over, true) + inCommon(below, under, true))
    },
    seatsOf: (pairs: readonly Pair[]): Pair[] =>
      pairs
        .toSorted((a, b) => names(b) - names(a))
        .flatMap(({ now: name, was: named }) =>
          fresh.mates(name).flatMap((a) => {
            const b = old.mates(named).find((each) => each.sort === a.sort && seated(a, each))
            return b === undefined ? [] : [{ now: a, was: b }]
          }),
        ),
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
            ? fresh.mates(each.now).some((at) => seated(at, pair.was))
            : old.mates(each.was).some((at) => seated(pair.now, at))
          votes += together ? names(each) : seat ? -names(each) : 0
        }
        return votes > -evenly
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
        const [here, there] = [fresh.unitOf(a)?.members, old.unitOf(b)?.members]
        const [held, holds] = [here && joinOf.get(here), there && joinOf.get(there)]
        if (held !== undefined || holds !== undefined) return held !== there || holds !== here
        const [mine, its] = [ofNow(a), ofWas(b)]
        return (mine !== undefined && !old.together(b, mine.was)) || (its !== undefined && !fresh.together(a, its.now))
      }
    },
  }
}
