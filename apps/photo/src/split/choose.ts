import type { Cut } from "./faces.ts"
import { apart } from "./kinds.ts"
import { type Look, lookOf, type Shown } from "./letters.ts"
import type { Text } from "./texts.ts"

const likely = 5
const sameSize = 0.06
export const sameColour = 48
export const strict = 0.05
const inLine = 0.08
const foreign = 0.06
export const otherFamily = 0.15
const anotherCut = 0.12
const mostCuts = 4
export const plain = [400, 600]

export type Line = { readonly at: number; readonly text: string; readonly shown: Shown }

export const lineScore = (own: Look | null) => (own === null ? 1.5 : Math.min(1.5, own.wrong))

export function best(line: Line, cuts: Iterable<Cut>, quick = false): Look | null {
  let found: Look | null = null
  for (const cut of cuts) {
    const own = lookOf(line.shown, cut, line.text, { quick })
    if (own !== null && (found === null || own.wrong < found.wrong)) found = own
  }
  return found
}

export function closest(line: Line, cuts: readonly Cut[], main?: string): Look | null {
  const rough = cuts
    .filter(({ weight }) => plain.includes(weight))
    .map((cut) => ({ cut, own: lookOf(line.shown, cut, line.text, { quick: true }) }))
    .map((each) => ({ ...each, score: lineScore(each.own) + (each.cut.family === main ? 0 : foreign) }))
    .toSorted((a, b) => a.score - b.score)
  const [first] = rough
  if (first === undefined || first.own === null) return null
  const { family, weight } = first.cut
  return best(
    line,
    cuts.filter((cut) => cut.family === family && Math.abs(cut.weight - weight) <= 100),
  )
}

export function vote(lines: readonly Line[], families: ReadonlyMap<string, readonly Cut[]>): string[] {
  const rough = [...families].map(([family, cuts]) => {
    const own = cuts.filter(({ weight }) => plain.includes(weight))
    return { family, cuts, score: lines.reduce((sum, line) => sum + lineScore(best(line, own, true)), 0) }
  })
  return rough
    .toSorted((a, b) => a.score - b.score)
    .slice(0, likely)
    .map(({ family, cuts }) => ({
      family,
      score: lines.reduce((sum, line) => sum + lineScore(best(line, cuts)), 0),
    }))
    .toSorted((a, b) => a.score - b.score)
    .map(({ family }) => family)
}

const close = (a: Look, b: Look) =>
  Math.max(a.size, b.size) / Math.min(a.size, b.size) < 1 + sameSize && apart(a.colour, 0, b.colour, 0) < sameColour

export function matesOf(
  looks: ReadonlyMap<number, Look>,
  texts: readonly Text[],
): ReadonlyMap<number, readonly number[]> {
  const mates = new Map<number, number[]>()
  for (const [at, look] of looks) {
    const { box } = texts[at]!
    const near = inLine * look.size
    const found = [...new Set(mates.values())].filter((set) =>
      set.some((other) => {
        const [there, { box: second }] = [looks.get(other)!, texts[other]!]
        const lined = [look.y - there.y, box.x - second.x, box.x + box.w - second.x - second.w]
        return lined.some((off) => Math.abs(off) < near) && close(look, there)
      }),
    )
    const all = [at, ...found.flat()]
    for (const each of all) mates.set(each, all)
  }
  return mates
}

export function alike(looks: ReadonlyMap<number, Look>, sizes: ReadonlyMap<number, number>): number[][] {
  const groups: number[][] = []
  for (const at of [...looks.keys()].toSorted((a, b) => sizes.get(a)! - sizes.get(b)!)) {
    const own = groups.find(
      ([first]) =>
        sizes.get(at)! / sizes.get(first!)! < 1 + sameSize &&
        apart(looks.get(first!)!.colour, 0, looks.get(at)!.colour, 0) < sameColour,
    )
    if (own === undefined) groups.push([at])
    else own.push(at)
  }
  return groups
}

export function fewest(tries: readonly Try[]): number[] {
  const total = (each: readonly number[]) => each.reduce((sum, one) => sum + one, 0)
  const chosen = [tries.reduce((best, { scores }, at) => (total(scores) < total(tries[best]!.scores) ? at : best), 0)]
  while (chosen.length < mostCuts) {
    const now = tries[0]!.scores.map((_, line) => Math.min(...chosen.map((at) => tries[at]!.scores[line]!)))
    const gains = tries.map(({ family, scores }) => {
      const known = chosen.some((at) => tries[at]!.family === family)
      const least = known ? strict : otherFamily
      return total(scores.map((one, line) => Math.max(0, now[line]! - one - least))) / (known ? 1 : 2)
    })
    const best = gains.reduce((a, gain, at) => (gain > gains[a]! ? at : a), 0)
    if (gains[best]! < anotherCut) break
    chosen.push(best)
    swapped(chosen, tries)
  }
  return chosen
}

type Try = { readonly family: string; readonly scores: readonly number[] }

function swapped(chosen: number[], tries: readonly Try[]) {
  const cost = (set: readonly number[]) =>
    tries[0]!.scores.reduce((sum, _, line) => sum + Math.min(...set.map((at) => tries[at]!.scores[line]!)), 0)
  let now = cost(chosen)
  chosen.forEach((held, place) => {
    tries.forEach(({ family }, at) => {
      if (family !== tries[held]!.family || chosen.includes(at)) return
      const other = cost(chosen.with(place, at))
      if (other >= now) return
      chosen[place] = at
      now = other
    })
  })
}
