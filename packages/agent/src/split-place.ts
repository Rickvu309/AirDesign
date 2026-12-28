import type * as doom from "@airdesign/doom"

import { apart, type Both, fine, type Match, type Part, type Spot } from "./split-match.js"

type Box = doom.Props["box"]
type Holder = NonNullable<ReturnType<Match["holderOf"]>>

export type Place = { readonly box: Box; readonly shifts: number }

const moved = 1.5
const nudged = 4

const plus = (a: Spot, b: Spot): Spot => ({ x: a.x + b.x, y: a.y + b.y })
const size = ({ x, y }: Spot) => Math.max(Math.abs(x), Math.abs(y))
const still: Spot = { x: 0, y: 0 }

function middleOf(spots: readonly Spot[]): Spot {
  const at = (pick: (spot: Spot) => number) => spots.map(pick).toSorted((a, b) => a - b)[Math.floor(spots.length / 2)]!
  return { x: at(({ x }) => x), y: at(({ y }) => y) }
}

export function placesIn({ film, both, above, holderOf }: Match, scale: number, boxOf: (own: Part) => Box) {
  const least = moved * scale
  const children = new Map<Part, Part[]>()
  for (const own of film) {
    if (both(own) === undefined || own.thing.sort === "group") continue
    for (const each of above(own)) children.set(each, [...(children.get(each) ?? []), own])
  }
  const standsAt = (own: Part) => [own, ...above(own)].map(boxOf).reduce<Spot>(plus, still)
  const driftOf = (own: Part, { old }: Both): Spot => {
    const held = own.thing.sort === "group" ? (children.get(own) ?? []) : []
    return held.length === 0 ? apart(own, old) : middleOf(held.map((each) => apart(each, both(each)!.old)))
  }
  const shiftOf = (own: Part, pair: Both, holder: Holder | undefined, inked: boolean) => {
    const goes = inked ? apart(pair.fresh.ink, pair.old.ink) : apart(pair.fresh, pair.old)
    const near = inked ? own.held.props.box!.h : nudged * least
    const drift = inked ? apart(own, pair.old.ink) : driftOf(own, pair)
    const raw = inked ? drift : apart(own, pair.old)
    const ways = [{ drift, raw, shift: goes }]
    if (holder !== undefined) {
      const rides = apart(standsAt(holder.own), holder.own)
      ways.push({
        drift: apart(drift, driftOf(holder.own, holder)),
        raw: apart(raw, apart(holder.own, holder.old)),
        shift: plus(apart(goes, apart(holder.fresh, holder.old)), rides),
      })
    }
    const way = size(ways.at(-1)!.drift) < size(ways[0]!.drift) - least ? ways.at(-1)! : ways[0]!
    if (size(way.drift) >= near) return undefined
    return !inked && size(way.drift) <= least ? apart(way.shift, way.raw) : way.shift
  }
  const stays = (own: Part): Spot => {
    const seen = above(own).find((each) => each.thing.sort !== "group" && both(each) !== undefined)
    return seen === undefined ? still : apart(standsAt(seen), seen)
  }
  const placeOf = (own: Part, inked: boolean): Place => {
    const held = own.held.props.box!
    const pair = both(own)!
    const shift = shiftOf(own, pair, holderOf(own), inked) ?? stays(own)
    const [parent] = above(own)
    const at = apart(plus(own, shift), parent && standsAt(parent))
    return { box: { ...held, x: fine(at.x), y: fine(at.y) }, shifts: size(shift) }
  }
  const liftOf = (own: Part, holds: boolean): Spot => {
    const strays = (each: Part) => apart(standsAt(each), both(each)!.fresh)
    const held = own.thing.sort === "group" ? (children.get(own) ?? []) : []
    const stray = held.length === 0 ? strays(own) : middleOf(held.map(strays))
    const [parent] = above(own)
    return apart(holds ? standsAt(own) : parent === undefined ? still : standsAt(parent), stray)
  }
  const under = (own: Part, parent: Part | undefined): Box => {
    const at = apart(standsAt(own), parent && standsAt(parent))
    return { ...boxOf(own), x: fine(at.x), y: fine(at.y) }
  }
  return { placeOf, liftOf, under }
}
export type Places = ReturnType<typeof placesIn>
