import { type Lines, rowsOf } from "./split-lines.js"
import { hasLetters, isWritten } from "./split-units.js"
import { saidBy } from "./split-says.js"

export type Sort = "words" | "picture" | "shape" | "group"
type Spot = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
export type Thing = {
  readonly key: string
  readonly up: string
  readonly name: string
  readonly sort: Sort
  readonly text: string
  readonly reads?: string
  readonly paint: string
  readonly box: Spot
}
export type Pair = { readonly now: Thing; readonly was: Thing }

const samePlace = 0.8
const nearPlace = 0.5
const beside = 0.004
const oneSize = 0.03
const still = 0.0035
const mostTried = 4_096
const closer = 0.01
const lower = 4
const sameHeight = 0.1

const middle = ({ box }: Thing) => [box.x + box.w / 2, box.y + box.h / 2] as const

function apart(a: Thing, b: Thing): number {
  const [[ax, ay], [bx, by]] = [middle(a), middle(b)]
  return Math.hypot(ax - bx, ay - by)
}

function shared(a: Spot, b: Spot, across = 0, down = 0): number {
  const wide = Math.min(a.x + a.w, b.x + across + b.w) - Math.max(a.x, b.x + across)
  const high = Math.min(a.y + a.h, b.y + down + b.h) - Math.max(a.y, b.y + down)
  if (wide <= 0 || high <= 0) return 0
  return (wide * high) / (a.w * a.h + b.w * b.h - wide * high)
}

const starts = (a: Spot, b: Spot, across = 0, down = 0) =>
  Math.abs(a.y - b.y - down) < beside &&
  [a.x - b.x, a.x + a.w - b.x - b.w, a.x + a.w / 2 - b.x - b.w / 2].some((off) => Math.abs(off - across) < beside)

const ofOneSize = (a: Spot, b: Spot) => Math.abs(a.w / b.w - 1) < oneSize && Math.abs(a.h / b.h - 1) < oneSize

function by<Key>(things: Iterable<Thing>, keyOf: (thing: Thing) => Key): Map<Key, Thing[]> {
  const found = new Map<Key, Thing[]>()
  for (const thing of things) {
    const list = found.get(keyOf(thing))
    if (list === undefined) found.set(keyOf(thing), [thing])
    else list.push(thing)
  }
  return found
}

export function pairsOf(now: readonly Thing[], was: readonly Thing[], given: readonly Pair[] = []): Pair[] {
  const pairs: Pair[] = []
  const [free, left] = [new Set(now), new Set(was)]
  const rows = rowsOf(now, was)
  const [nowUp, wasUp] = [now, was].map((things) => new Map(things.map((each) => [each.key, each]))) as [
    Map<string, Thing>,
    Map<string, Thing>,
  ]
  const [nowIn, wasIn] = [by(now, ({ up }) => up), by(was, ({ up }) => up)]
  const saidIn = (held: ReadonlyMap<string, readonly Thing[]>) => {
    const known = new Map<string, ReadonlySet<string>>()
    return (up: string) => {
      const found =
        known.get(up) ?? new Set((held.get(up) ?? []).flatMap((each) => (hasLetters(each) ? [each.text] : [])))
      known.set(up, found)
      return found
    }
  }
  const [nowSaid, wasSaid] = [saidIn(nowIn), saidIn(wasIn)]
  const strangers = (a: Thing, b: Thing) => {
    const [ones, others] = [nowSaid(a.up), wasSaid(b.up)].map((said) =>
      [...said].filter((text) => text !== a.text),
    ) as [string[], string[]]
    const known = new Set(others)
    return ones.length > 0 && others.length > 0 && !ones.some((text) => known.has(text))
  }
  let elsewhere = (_a: Thing, _b: Thing) => false
  const pair = (a: Thing, b: Thing) => {
    if (!free.has(a) || !left.has(b) || (isWritten(a) && isWritten(b) && elsewhere(a, b))) return
    free.delete(a)
    left.delete(b)
    pairs.push({ now: a, was: b })
  }
  const best = (found: readonly (Pair & { readonly worth: number })[]) => {
    for (const each of found.toSorted((one, other) => other.worth - one.worth)) pair(each.now, each.was)
  }
  const take = (ones: Iterable<Thing>, others: Iterable<Thing>, worth: (a: Thing, b: Thing) => number) => {
    const rest = [...others].filter((each) => left.has(each))
    best(
      [...ones].flatMap((a) =>
        free.has(a)
          ? rest.flatMap((b) => {
              const own = worth(a, b)
              return own > 0 ? [{ now: a, was: b, worth: own }] : []
            })
          : [],
      ),
    )
  }
  const alike = (worth: (a: Thing, b: Thing) => number) => (a: Thing, b: Thing) => (a.sort === b.sort ? worth(a, b) : 0)
  const place =
    (least: number, across = 0, down = 0) =>
    (a: Thing, b: Thing) => {
      const own = shared(a.box, b.box, across, down)
      return own > least ? own : 0
    }

  const wordsBy = (things: Iterable<Thing>) =>
    by(
      [...things].filter(({ sort }) => sort === "words"),
      ({ text }) => text,
    )
  const [saidNow, saidWas] = [wordsBy(now), wordsBy(was)]
  const isOnly = ({ text }: Thing) => saidNow.get(text)?.length === 1 && saidWas.get(text)?.length === 1
  const sayingOnce = () => {
    const found = [...saidNow].flatMap(([text, [a]]) => {
      const [b] = saidWas.get(text) ?? []
      return a !== undefined && b !== undefined && isOnly(a) && hasLetters(a) ? [{ now: a, was: b }] : []
    })
    for (const each of rows.settled(found)) pair(each.now, each.was)
  }
  const near = (a: Thing, b: Thing) => rows.alike(a, b) + closer / (1 + apart(a, b))
  const nearest = (
    which: (thing: Thing) => boolean,
    keyOf: (thing: Thing) => string,
    fit: (a: Thing, b: Thing) => boolean,
  ) => {
    const known = by([...left].filter(which), keyOf)
    for (const [key, own] of by([...free].filter(which), keyOf)) {
      const other = known.get(key) ?? []
      if (own.length * other.length <= mostTried) take(own, other, (a, b) => (fit(a, b) ? near(a, b) : 0))
      else for (const [at, each] of own.entries()) if (other[at] && fit(each, other[at])) pair(each, other[at])
    }
  }
  const sayingTheSame = (letters: boolean) =>
    nearest(
      (each) => each.sort === "words" && hasLetters(each) === letters,
      ({ text }) => text,
      (a, b) => !strangers(a, b),
    )
  const holdersOf = () => {
    const votes = new Map<string, Pair & { worth: number }>()
    for (const { now: a, was: b } of pairs) {
      if (a.sort !== "words" || !hasLetters(a) || a.text !== b.text) continue
      let [one, other] = [nowUp.get(a.up), wasUp.get(b.up)]
      while (one !== undefined && other !== undefined) {
        const key = `${one.key} ${other.key}`
        const known = votes.get(key) ?? { now: one, was: other, worth: 0.5 * shared(one.box, other.box) }
        if (one.sort === other.sort) votes.set(key, { ...known, worth: known.worth + 1 })
        ;[one, other] = [nowUp.get(one.up), wasUp.get(other.up)]
      }
    }
    best([...votes.values()])
  }
  const heldIn = () => {
    for (let at = 0; at < pairs.length; at += 1) {
      const { now: a, was: b } = pairs[at]!
      const [ones, others] = [nowIn.get(a.key), wasIn.get(b.key)]
      if (ones === undefined || others === undefined) continue
      const [across, down] = [a.box.x - b.box.x, a.box.y - b.box.y]
      take(
        ones,
        others,
        alike((one, other) => (one.sort === "words" && one.text === other.text ? near(one, other) : 0)),
      )
      take(ones, others, alike(place(nearPlace, across, down)))
      take(
        ones,
        others,
        alike((one, other) => (one.sort === "words" && starts(one.box, other.box, across, down) ? 1 : 0)),
      )
    }
  }
  const besideWords = () => {
    const known = pairs.filter(({ now: a, was: b }) => a.sort === "words" && a.text === b.text)
    const rest = [...left]
    for (const a of free) {
      if (known.length === 0) return
      let [near, far] = [known[0]!, Infinity]
      for (const each of known) {
        const own = apart(a, each.now)
        if (own < far) [near, far] = [each, own]
      }
      const [across, down] = [near.now.box.x - near.was.box.x, near.now.box.y - near.was.box.y]
      const fits = ({ box }: Thing) =>
        a.sort === "words" ? starts(a.box, box, across, down) : shared(a.box, box, across, down) > samePlace
      const found = rest.find((b) => a.sort === b.sort && left.has(b) && fits(b))
      if (found !== undefined) pair(a, found)
    }
  }

  for (const each of given) pair(each.now, each.was)
  for (const each of rows.still) pair(each.now, each.was)
  for (const each of rows.joined) if (each.now.sort === each.was.sort) pair(each.now, each.was)
  sayingOnce()
  elsewhere = rows.elsewhere([...pairs])
  for (const each of rows.seatsOf(
    pairs.filter(({ now: a, was: b }) => hasLetters(a) && a.text === b.text && isOnly(a)),
  ))
    pair(each.now, each.was)
  holdersOf()
  heldIn()
  take(
    free,
    left,
    alike((a, b) => (a.sort === "words" && a.text === b.text && !strangers(a, b) ? place(samePlace)(a, b) : 0)),
  )
  sayingTheSame(true)
  nearest(
    (each) => saidBy(each) !== "",
    saidBy,
    (a, b) => a.sort !== b.sort || a.sort === "picture",
  )
  holdersOf()
  heldIn()
  besideWords()
  take(
    free,
    left,
    alike((a, b) => (a.sort === "words" && starts(a.box, b.box) ? 1 : 0)),
  )
  sayingTheSame(false)
  take(
    free,
    left,
    alike((a, b) => (a.sort === "words" ? 0 : place(nearPlace)(a, b))),
  )
  heldIn()
  nearest(
    ({ sort }) => sort !== "words",
    ({ sort, name }) => `${sort} ${name}`,
    (a, b) => ofOneSize(a.box, b.box),
  )
  take(free, left, (a, b) => (isWritten(a) && isWritten(b) ? place(nearPlace)(a, b) : 0))
  const alone = (thing: Thing, lines: Lines) => lines.column(thing).length === 1
  take(
    free,
    left,
    alike((a, b) => {
      const close = Math.abs(a.box.x - b.box.x) < beside && Math.abs(a.box.y - b.box.y) < lower * b.box.h
      const both = a.sort === "words" && Math.abs(a.box.h / b.box.h - 1) < sameHeight
      return close && both && alone(a, rows.fresh) && alone(b, rows.old) ? near(a, b) : 0
    }),
  )
  return pairs
}

export function movesOf(
  pairs: readonly Pair[],
): { readonly pair: Pair; readonly across: number; readonly down: number }[] {
  const known = new Map(pairs.map((pair) => [pair.now.key, pair]))
  const least = (from: number, long: number, was: number, its: number) =>
    [from - was, from + long / 2 - was - its / 2, from + long - was - its].toSorted(
      (a, b) => Math.abs(a) - Math.abs(b),
    )[0]!
  const shift = ({ now: { box: a }, was: { box: b } }: Pair) =>
    [least(a.x, a.w, b.x, b.w), least(a.y, a.h, b.y, b.h)] as const
  return pairs.flatMap((pair) => {
    const [across, down] = shift(pair)
    if (Math.hypot(across, down) < still) return []
    const holder = known.get(pair.now.up)
    const same = holder !== undefined && holder.was.key === pair.was.up
    const [own, its] = same ? shift(holder) : [0, 0]
    return Math.hypot(across - own, down - its) < still ? [] : [{ pair, across, down }]
  })
}
