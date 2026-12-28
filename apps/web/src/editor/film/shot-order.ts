import * as doom from "@airdesign/doom"
import { moveSlides } from "../deck-session/index"
import type { FilmCut } from "@/film-read/read-film"

function reordered<Item>(items: readonly Item[], from: number, place: number): readonly Item[] {
  const others = items.filter((_, index) => index !== from)
  return [...others.slice(0, place), ...items.slice(from, from + 1), ...others.slice(place)]
}

export const startsOf = (beats: readonly number[]): readonly number[] =>
  beats.map((_, index) => beats.slice(0, index).reduce((sum, each) => sum + each, 0))

export function placeNear(beats: readonly number[], from: number, start: number): number {
  const others = beats.filter((_, index) => index !== from)
  const gaps = [...startsOf(others), others.reduce((sum, each) => sum + each, 0)]
  const far = gaps.map((gap) => Math.abs(gap - start))
  return far.indexOf(Math.min(...far))
}

export function startsWhile(beats: readonly number[], carried: number, start: number): readonly number[] {
  const order = reordered([...beats.keys()], carried, placeNear(beats, carried, start))
  const starts = startsOf(order.map((index) => beats[index] ?? 0))
  const furthest = beats.reduce((sum, each) => sum + each, 0) - (beats[carried] ?? 0)
  return beats.map((_, index) =>
    index === carried ? Math.min(furthest, Math.max(0, start)) : (starts[order.indexOf(index)] ?? 0),
  )
}

export function orderWrites(
  view: doom.Doom,
  cuts: readonly Pick<FilmCut, "slide">[],
  from: number,
  place: number,
): readonly doom.Write[] {
  const moved = cuts[from]
  if (moved === undefined || place === from) return []
  const others = cuts.filter((_, index) => index !== from)
  const slides = doom.slidesOf(view).map(({ id }) => id)
  const next = others[place]
  const last = others.at(-1)
  if (last === undefined) return []
  const at = next === undefined ? slides.indexOf(last.slide) + 1 : slides.indexOf(next.slide)
  return moveSlides(view, [moved.slide], at)
}
