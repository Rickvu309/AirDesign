import { hides, isOver } from "./split-hidden.js"
import type { Match, Part, ScreenPart } from "./split-match.js"

export type Lifted = { readonly over: Part; readonly own: Part }

export function liftedIn(match: Match, isOut: (own: Part) => boolean): Lifted[] {
  const { film, now, oldOf, filmFor } = match
  const at = new Map(film.map((own, index) => [own, index]))
  const solid = film.filter((own) => hides(own.held))
  const ownOf = (part: ScreenPart) => {
    const old = oldOf(part)
    return old && filmFor(old)
  }
  const stands = new Map<ScreenPart, { readonly base: Part; readonly order: number }>()
  const lifted: Lifted[] = []
  const under: ScreenPart[] = []
  for (const part of now) {
    const own = ownOf(part)
    if (own === undefined || part.thing.sort === "group" || isOut(own)) continue
    const place = { base: own, order: at.get(own)! }
    const over = under
      .filter((each) => isOver(each.thing, part.thing))
      .map((each) => stands.get(each)!)
      .toSorted((a, b) => b.order - a.order)[0]
    const wasSeen = !solid.some((each) => at.get(each)! > at.get(own)! && isOver(each.thing, own.thing))
    const isFree = over !== undefined && over.base !== own && !match.above(over.base).includes(own)
    const goes = isFree && over.order >= place.order && wasSeen
    if (goes) lifted.push({ over: over.base, own })
    stands.set(part, goes ? over : place)
    if (hides(own.held)) under.push(part)
  }
  return lifted
}
