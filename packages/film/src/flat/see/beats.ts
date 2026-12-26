import { looksIn, type Staged, turnsIn } from "./staged.js"

export type Seen = { readonly shot: number; readonly beat: number; readonly until?: number }
type Worth = Seen & { readonly weight: number }

export const lastBeat = 0.02
const weights = { first: 1, last: 3, joining: 3, joined: 2, press: 2.5, lands: 2, between: 1.2 } as const
const farthest = 1.5
const least = 0.4
const longMove = 0.4

function worthIn({ plan, played: { own, next } }: Staged, at: number): readonly Worth[] {
  const found: Worth[] = []
  const { beats, same, join } = own
  const { spans, presses } = plan
  const last = beats - lastBeat
  const add = (weight: number, beat: number) => {
    if (beat >= 0 && beat <= last) found.push({ shot: at, beat: Math.round(beat * 100) / 100, weight })
  }
  add(weights.last, last)
  const pairs = (same?.pairs ?? []).map(({ at: from = 0, beats: long = same!.beats }) => ({ from, long }))
  const [first] = pairs
  if (first === undefined && join === undefined) add(weights.first, 0)
  if (first !== undefined) {
    add(weights.joining, first.from + first.long * 0.45)
    add(weights.joined, Math.max(...pairs.map(({ from, long }) => from + long)))
  }
  if (join !== undefined) {
    add(weights.joining, join.beats * 0.12)
    add(weights.joined, join.beats / 2)
  }
  if (next?.join !== undefined) add(weights.joining, (next.join.lasts ?? beats) - next.join.beats * 0.12)
  for (const press of presses) add(weights.press, press.at)
  const moves = [...spans.values()].flatMap((own) => [...own.values()])
  for (const { start, end } of [...moves, ...looksIn(plan), ...turnsIn(plan)]) {
    add(weights.lands, end)
    if (end - start >= longMove) add(weights.between, (start + end) / 2)
  }
  return found
}

export function beatsWorth(staged: readonly (Staged | undefined)[], most: number): readonly Seen[] {
  const open = staged.flatMap((each, at) => (each === undefined ? [] : worthIn(each, at)))
  const chosen: Worth[] = []
  const gapOf = ({ shot, beat }: Worth) =>
    Math.min(farthest, ...chosen.filter((each) => each.shot === shot).map((each) => Math.abs(each.beat - beat)))
  while (chosen.length < most) {
    let [best, value]: [Worth | undefined, number] = [undefined, least]
    for (const each of open) {
      const worth = each.weight * gapOf(each)
      if (worth > value) [best, value] = [each, worth]
    }
    if (best === undefined) break
    chosen.push(best)
  }
  return chosen
    .toSorted((one, other) => one.shot - other.shot || one.beat - other.beat)
    .map(({ shot, beat }) => ({ shot, beat }))
}
