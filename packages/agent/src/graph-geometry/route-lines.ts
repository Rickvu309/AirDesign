import { type GraphLine, overlaps } from "./graph-shape.js"
import { type Route, type Scene, meeting, titleClear } from "./line-scene.js"
import { type Drawn, type Tally, price, routeLine, spent } from "./route-line.js"

const clashes = (one: Route, two: Route) => {
  const [first, second] = [one.legs, two.legs]
  return (
    first.some((leg) => second.some((other) => meeting(leg, other) !== "clear")) ||
    (one.label !== undefined && second.some((leg) => overlaps(leg, one.label!, titleClear))) ||
    (two.label !== undefined && first.some((leg) => overlaps(leg, two.label!, titleClear))) ||
    (one.label !== undefined && two.label !== undefined && overlaps(one.label, two.label, titleClear))
  )
}

const lost = 10_000
const settleRounds = 3

export const costOf = (drawn: Drawn) => drawn.reduce((sum, route) => sum + (route?.cost ?? lost), 0)

export function settle(scene: Scene, lines: readonly GraphLine[], drawn: Drawn, tally: Tally): Drawn {
  let kept = [...drawn]
  const alone = lines.map((_, at) => routeLine(scene, lines, drawn, at, tally, { lines: true }))
  for (let round = 0; round < settleRounds; round += 1) {
    const before = costOf(kept)
    for (const at of lines.keys()) {
      if (spent(tally)) break
      kept[at] = routeLine(scene, lines, kept, at, tally) ?? kept[at]
      const wish = alone[at]
      if (wish === undefined || (kept[at]?.cost ?? lost) <= wish.cost + price.bend) continue
      const moved = lines.flatMap((_, other) =>
        other !== at && kept[other] !== undefined && clashes(wish, kept[other]) ? [other] : [],
      )
      const next = kept.map((route, other) => (other === at || moved.includes(other) ? undefined : route))
      for (const each of [at, ...moved]) next[each] = routeLine(scene, lines, next, each, tally)
      if (costOf(next) < costOf(kept) - 1) kept = next
    }
    if (spent(tally) || costOf(kept) > before - 1) break
  }
  return kept
}

export function routeAll(scene: Scene, lines: readonly GraphLine[], tally: Tally): Drawn {
  const reach = ({ from, to }: GraphLine) => {
    const [a, b] = [scene.places.get(from)!, scene.places.get(to)!]
    return Math.abs(a.x + a.w / 2 - b.x - b.w / 2) + Math.abs(a.y + a.h / 2 - b.y - b.h / 2)
  }
  const order = lines
    .map((line, at) => ({ at, key: line.path ? -1 : reach(line) }))
    .toSorted((one, two) => one.key - two.key || one.at - two.at)
  const drawn: (Route | undefined)[] = lines.map(() => undefined)
  for (const { at } of order) drawn[at] = routeLine(scene, lines, drawn, at, tally)
  return drawn
}
