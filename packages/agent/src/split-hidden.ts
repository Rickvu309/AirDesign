import type * as doom from "@airdesign/doom"

import { type Rows, rowsOf } from "./split-lines.js"
import { fine, type Match, type Part, type ScreenPart } from "./split-match.js"
import type { Pair, Thing } from "./split-pairs.js"
import { isName, isWritten } from "./split-units.js"
import { misread, rewordedIn, sameWords, saidBy } from "./split-says.js"

const mostly = 0.5
const stillThere = 0.004
const covering = 0.6
const asides = 6
const nearly = 0.8
const lineFirst = 16

export function covered({ box: over }: Thing, { box: under }: Thing): number {
  const wide = Math.min(over.x + over.w, under.x + under.w) - Math.max(over.x, under.x)
  const high = Math.min(over.y + over.h, under.y + under.h) - Math.max(over.y, under.y)
  return wide <= 0 || high <= 0 ? 0 : (wide * high) / (under.w * under.h)
}

export const isOver = (over: Thing, under: Thing) => covered(over, under) >= covering

function placesOf(rows: Rows, pairs: readonly Pair[], once: ReadonlySet<string>) {
  const [byWas, byNow] = [
    new Map(pairs.map((each) => [each.was, each])),
    new Map(pairs.map((each) => [each.now, each])),
  ]
  const named = pairs.filter(({ now, was }) => saidBy(now) === saidBy(was) && once.has(saidBy(now)))
  const isNamed = new Set(named)
  const twins = [...rows.twins].map(([now, was]) => ({ now, was }))
  const still = new Set(rows.still.map(({ was }) => was))
  const nameOf = (mates: readonly Thing[], known: ReadonlyMap<Thing, Pair>) =>
    mates.flatMap((at) => known.get(at) ?? []).filter((pair) => isNamed.has(pair))
  const far = (a: Thing, b: Thing) => Math.hypot(a.box.x - b.box.x, a.box.y - b.box.y)
  return {
    rowOf: (b: Thing) => nameOf(rows.old.mates(b), byWas)[0],
    isKnown: (b: Thing): boolean => {
      const own = byWas.get(b)
      if (own !== undefined && (isNamed.has(own) || still.has(b))) return true
      const row = nameOf(rows.old.mates(b), byWas)
      if (rows.old.mates(b).length > 0)
        return row.some(({ now }) => own === undefined || rows.fresh.mates(now).includes(own.now))
      const [near] = named.toSorted((one, other) => far(one.was, b) - far(other.was, b))
      if (own === undefined || near === undefined) return false
      const [across, down] = [own.now.box.x - b.box.x, own.now.box.y - b.box.y]
      const { now, was } = near
      return (
        Math.abs(now.box.x - was.box.x - across) < stillThere && Math.abs(now.box.y - was.box.y - down) < stillThere
      )
    },
    beside: (b: Thing): { readonly near: Thing[]; readonly after: Thing[] } => {
      const away = ({ was }: Pair, across: number) =>
        Math.abs(was.box.x - b.box.x) * across + Math.abs(was.box.y - b.box.y)
      const besideOf = (anchors: readonly Pair[], across: number): Thing[] => {
        const near = anchors.filter(({ was }) => was !== b && Math.abs(was.box.y - b.box.y) < asides * was.box.h)
        const [pair] = near.toSorted((one, other) => away(one, across) - away(other, across))
        if (pair === undefined) return []
        const { now, was } = pair
        return [{ ...b, box: { ...b.box, x: b.box.x + now.box.x - was.box.x, y: b.box.y + now.box.y - was.box.y } }]
      }
      const before = ({ was }: Pair) => was.box.x < b.box.x
      return {
        near: [named, twins].flatMap((each) => [...besideOf(each, 1 / lineFirst), ...besideOf(each, 1)]),
        after: [named, twins].flatMap((each) => besideOf(each.filter(before), 1 / lineFirst)),
      }
    },
    isTaken: (a: Thing) => nameOf(rows.fresh.mates(a), byNow).length > 0,
  }
}

function saidOnce(sides: readonly (readonly Thing[])[]): ReadonlySet<string> {
  const counts = sides.map((things) => {
    const found = new Map<string, number>()
    for (const text of things.map(saidBy)) found.set(text, (found.get(text) ?? 0) + 1)
    return found
  })
  return new Set(
    [...counts[0]!.keys()].filter((text) => isName(text) && counts.every((found) => found.get(text) === 1)),
  )
}

const standsOn = ({ box: a }: Thing, { box: b }: Thing) =>
  Math.abs(a.y + a.h / 2 - b.y - b.h / 2) < b.h * nearly &&
  [a.x - b.x, a.x + a.w - b.x - b.w].some((off) => Math.abs(off) < b.h * nearly)

const isWrittenPart = ({ thing }: Part) => isWritten(thing)

function unseen(own: Part, { above }: Match, over: readonly Thing[]): boolean {
  const out = ({ held: { props } }: Part) => props.hidden === true || props.opacity === 0
  return out(own) || above(own).some(out) || over.some((each) => isOver(each, own.thing))
}

function isAway(match: Match, over: (own: Part) => readonly Thing[]) {
  return (part: ScreenPart) => {
    if (match.isLeftOut(part) || match.isLifted(part)) return false
    const own = match.filmFor(part)
    if (own === undefined || unseen(own, match, over(own))) return true
    const [mine, its] = [own.thing.text, saidBy(part.thing)]
    if (mine === "" || its === "" || sameWords(mine, its)) return false
    return part.thing.sort === "words" || !misread(mine, its)
  }
}

type KeptOut = {
  readonly out: ReadonlySet<ScreenPart>
  readonly astray: ReadonlySet<ScreenPart>
  readonly away: ReadonlySet<ScreenPart>
}

export function keptOut(match: Match, over: (own: Part) => readonly Thing[]): KeptOut {
  const { was, now, pairs, isNew, oldOf, freshOf } = match
  const things = (parts: readonly Part[]) => parts.map(({ thing }) => thing)
  const [fresh, old] = [now.filter(isWrittenPart), was.filter(isWrittenPart)]
  const away = new Set(old.filter(isAway(match, over)))
  const [out, follow] = [new Set<ScreenPart>(), new Set<ScreenPart>()]
  if (away.size === 0) return { out, astray: out, away }
  const rows = rowsOf(things(now), things(was))
  const { rowOf, isKnown, isTaken, beside } = placesOf(rows, pairs, saidOnce([things(now), things(was)]))
  const reworded = rewordedIn(things(old).map(saidBy))
  const shown = (part: ScreenPart) => {
    const from = oldOf(part)
    return from !== undefined && !away.has(from) && sameWords(saidBy(from.thing), saidBy(part.thing))
  }
  const risky = fresh.filter((part) => !shown(part))
  for (const from of away) {
    const { thing } = from
    const [says, next, row] = [saidBy(thing), freshOf(from), rowOf(thing)]
    const wanders =
      says !== "" &&
      (next === undefined || !sameWords(saidBy(next.thing), says)) &&
      !old.some((each) => !away.has(each) && saidBy(each.thing) === says)
    const known = isKnown(thing)
    const inRow = row === undefined ? [] : rows.fresh.mates(row.now)
    const listed = rows.old.mates(thing).length > 0
    const { near: spots, after } = beside(thing)
    const looksLike = (own: Thing) => says !== "" && own.sort !== thing.sort && misread(saidBy(own), says)
    const swapped = fresh.filter(
      (part) =>
        part !== next &&
        !isNew(part) &&
        saidBy(part.thing) === says &&
        [...spots, ...after].some((spot) => standsOn(part.thing, spot)),
    )
    for (const part of says === "" ? [] : swapped) {
      out.add(part)
      follow.add(part)
    }
    for (const part of risky) {
      if (known && part === next) continue
      const own = part.thing
      const seat = (saidBy(own) !== "" || says === "") && rows.seated(own, thing)
      const could = known
        ? (seat && inRow.includes(own)) ||
          (wanders && (saidBy(own) === says || looksLike(own) || (isNew(part) && reworded(says, saidBy(own)))))
        : (says !== "" && saidBy(own) === says) ||
          looksLike(own) ||
          reworded(says, saidBy(own)) ||
          (listed && seat && !isTaken(own))
      if (could || (isNew(part) && spots.some((spot) => standsOn(own, spot)))) out.add(part)
    }
  }
  for (const part of risky) {
    if (!isNew(part) || rows.fresh.mates(part.thing).length === 0) continue
    const peers = old.filter(({ thing }) => rows.old.mates(thing).length > 0 && rows.seated(part.thing, thing))
    const gone = peers.filter((each) => away.has(each)).length
    if (gone > 1 && gone >= mostly * peers.length) out.add(part)
  }
  const strays = (part: ScreenPart) => {
    const from = oldOf(part)
    return from !== undefined && rows.old.mates(from.thing).length > 0 && !isKnown(from.thing)
  }
  return { out, astray: new Set([...follow, ...[...out].filter(strays)]), away }
}

type Boxes = (own: Part) => doom.Props["box"]
export type Cover = { readonly own?: Part; readonly under: readonly Part[]; readonly thing: Thing }

export const hides = ({ props }: Pick<Part["held"], "props">) =>
  props.hidden !== true && props.text === undefined && (props.opacity ?? 1) > mostly && (props.fills ?? []).length > 0

export function coversOf({ film, known, above }: Match, beside: readonly Pick<Part, "held" | "thing">[]): Cover[] {
  const at = new Map(film.map((own, index) => [own, index]))
  const own = film.flatMap((each): Cover[] => {
    if (known(each) || !hides(each.held)) return []
    const holders = new Set(above(each))
    const lower = film.filter((other) => at.get(other)! < at.get(each)! && !holders.has(other))
    return [
      {
        own: each,
        thing: each.thing,
        under: lower.filter((other) => isWrittenPart(other) && isOver(each.thing, other.thing)),
      },
    ]
  })
  const over = beside.filter(({ held }) => hides(held))
  const outside = over.map(({ thing }) => ({
    thing,
    under: film.filter((each) => isWrittenPart(each) && isOver(thing, each.thing)),
  }))
  return [...own, ...outside].filter(({ under }) => under.length > 0)
}

export function placedWith({ above }: Match, wide: number, boxOf: Boxes) {
  const moved = (own: Part): Thing => {
    const { w, h } = boxOf(own)
    const boxes = [own, ...above(own)].map(boxOf)
    const [x, y] = [boxes.reduce((sum, box) => sum + box.x, 0), boxes.reduce((sum, box) => sum + box.y, 0)]
    return { ...own.thing, box: { x: x / wide, y: y / wide, w: w / wide, h: h / wide } }
  }
  const follow = ({ own, under }: Cover): doom.Props["box"] | undefined => {
    const first = under[0]!
    if (own === undefined) return undefined
    const [holder] = above(own)
    const lift = (thing: Thing | undefined, was: Thing | undefined) => [
      (thing?.box.x ?? 0) - (was?.box.x ?? 0),
      (thing?.box.y ?? 0) - (was?.box.y ?? 0),
    ]
    const [across, down] = lift(moved(first), first.thing)
    const [along, below] = lift(holder && moved(holder), holder?.thing)
    const box = own.held.props.box!
    const wider = Math.max(0, moved(first).box.w - first.thing.box.w) * wide
    return {
      ...box,
      x: fine(box.x + (across! - along!) * wide),
      y: fine(box.y + (down! - below!) * wide),
      w: fine(box.w + wider),
    }
  }
  return { moved, follow }
}
