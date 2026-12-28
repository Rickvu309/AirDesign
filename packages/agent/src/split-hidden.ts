import type * as doom from "@airdesign/doom"

import { hasLetters, inColumn, type Rows, rowsOf } from "./split-lines.js"
import { fine, type Match, type Part, type ScreenPart } from "./split-match.js"
import { sameWords } from "./split-merge.js"
import type { Pair, Thing } from "./split-pairs.js"

const mostly = 0.5
const stillThere = 0.004
const covering = 0.6

const wordsIn = (text: string) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [])

export function reworded(a: string, b: string): boolean {
  const [one, other] = [wordsIn(a), wordsIn(b)]
  const both = [...one].filter((word) => other.has(word) && hasLetters({ text: word })).length
  return both > 0 && both >= mostly * Math.min(one.size, other.size)
}

export function covered({ box: over }: Thing, { box: under }: Thing): number {
  const wide = Math.min(over.x + over.w, under.x + under.w) - Math.max(over.x, under.x)
  const high = Math.min(over.y + over.h, under.y + under.h) - Math.max(over.y, under.y)
  return wide <= 0 || high <= 0 ? 0 : (wide * high) / (under.w * under.h)
}

const covers = (over: Thing, under: Thing) => covered(over, under) >= covering

function placesOf(rows: Rows, pairs: readonly Pair[], once: ReadonlySet<string>) {
  const [byWas, byNow] = [
    new Map(pairs.map((each) => [each.was, each])),
    new Map(pairs.map((each) => [each.now, each])),
  ]
  const named = pairs.filter(({ now, was }) => now.text === was.text && once.has(now.text))
  const isNamed = new Set(named)
  const nameOf = (mates: readonly Thing[], known: ReadonlyMap<Thing, Pair>) =>
    mates.flatMap((at) => known.get(at) ?? []).filter((pair) => isNamed.has(pair))
  const far = (a: Thing, b: Thing) => Math.hypot(a.box.x - b.box.x, a.box.y - b.box.y)
  return {
    rowOf: (b: Thing) => nameOf(rows.old.mates(b), byWas)[0],
    isKnown: (b: Thing): boolean => {
      const own = byWas.get(b)
      if (own !== undefined && isNamed.has(own)) return true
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
    isTaken: (a: Thing) => nameOf(rows.fresh.mates(a), byNow).length > 0,
  }
}

function saidOnce(sides: readonly (readonly Thing[])[]): ReadonlySet<string> {
  const counts = sides.map((things) => {
    const found = new Map<string, number>()
    for (const { sort, text } of things) if (sort === "words") found.set(text, (found.get(text) ?? 0) + 1)
    return found
  })
  return new Set(
    [...counts[0]!.keys()].filter((text) => hasLetters({ text }) && counts.every((found) => found.get(text) === 1)),
  )
}

const isWritten = ({ thing }: Part) => thing.sort === "words" || thing.sort === "picture"

function unseen(own: Part, { above }: Match, over: readonly Thing[]): boolean {
  const out = ({ held: { props } }: Part) => props.hidden === true || props.opacity === 0
  return out(own) || above(own).some(out) || over.some((each) => covers(each, own.thing))
}

export function keptOut(match: Match, over: (own: Part) => readonly Thing[]): ReadonlySet<ScreenPart> {
  const { was, now, pairs, isNew, oldOf, freshOf, filmFor } = match
  const things = (parts: readonly Part[]) => parts.map(({ thing }) => thing)
  const [fresh, old] = [now.filter(isWritten), was.filter(isWritten)]
  const isAway = (part: ScreenPart) => {
    const own = filmFor(part)
    return (
      own === undefined ||
      (part.thing.sort === "words" && !sameWords(own.thing.text, part.thing.text)) ||
      unseen(own, match, over(own))
    )
  }
  const away = new Set(old.filter(isAway))
  const out = new Set<ScreenPart>()
  if (away.size === 0) return out
  const rows = rowsOf(things(fresh), things(old))
  const { rowOf, isKnown, isTaken } = placesOf(rows, pairs, saidOnce([things(now), things(was)]))
  const shown = (part: ScreenPart) => {
    const from = oldOf(part)
    return from !== undefined && !away.has(from) && sameWords(from.thing.text, part.thing.text)
  }
  const risky = fresh.filter((part) => !shown(part))
  for (const from of away) {
    const { thing } = from
    const row = rowOf(thing)
    const next = freshOf(from)
    const wanders =
      thing.text !== "" &&
      (next === undefined || !sameWords(next.thing.text, thing.text)) &&
      !old.some((each) => !away.has(each) && each.thing.text === thing.text)
    const known = isKnown(thing)
    const inRow = row === undefined ? [] : rows.fresh.mates(row.now)
    const listed = rows.old.mates(thing).length > 0
    for (const part of risky) {
      const own = part.thing
      const seat = own.box.w > 0 && inColumn(own, thing)
      const could = known
        ? (isNew(part) && seat && inRow.includes(own)) || (wanders && own.text === thing.text)
        : (own.text !== "" && own.text === thing.text) ||
          reworded(own.text, thing.text) ||
          (listed && seat && !isTaken(own))
      if (could) out.add(part)
    }
  }
  for (const part of risky) {
    if (!isNew(part) || rows.fresh.mates(part.thing).length === 0) continue
    const peers = old.filter(({ thing }) => inColumn(thing, part.thing) && rows.old.mates(thing).length > 0)
    const gone = peers.filter((each) => away.has(each)).length
    if (gone > 1 && gone >= mostly * peers.length) out.add(part)
  }
  return out
}

type Boxes = (own: Part) => doom.Props["box"]
export type Cover = { readonly own?: Part; readonly under: readonly Part[]; readonly thing: Thing }

const hides = ({ props }: Pick<Part["held"], "props">) =>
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
        under: lower.filter((other) => isWritten(other) && covers(each.thing, other.thing)),
      },
    ]
  })
  const over = beside.filter(({ held }) => hides(held))
  const outside = over.map(({ thing }) => ({
    thing,
    under: film.filter((each) => isWritten(each) && covers(thing, each.thing)),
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
