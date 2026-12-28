import * as doom from "@airdesign/doom"

import { tempoOf } from "./film-photos.js"
import { timingOf } from "./film-problems.js"

type Rest = { readonly shot: string; readonly beat: number; readonly seconds: number }

const shortest = 0.25
const nearly = 0.05

const rounded = (value: number) => String(Math.round(value * 10) / 10)

export function stillOf(view: doom.Doom, rests: readonly Rest[]): Readonly<Record<string, readonly string[]>> {
  const shots = doom.slidesOf(view).flatMap((slide) => {
    const { beats } = timingOf(view, slide.id) ?? {}
    return beats === undefined || doom.propOf(slide, "skipped") === true ? [] : [{ id: slide.id as string, beats }]
  })
  const still: Record<string, string[]> = {}
  for (const { shot, beat, seconds } of rests) {
    if (seconds < shortest) continue
    let [from, left] = [beat, (seconds * tempoOf(view)) / 60]
    for (const { id, beats } of shots.slice(shots.findIndex(({ id }) => id === shot))) {
      const end = Math.min(from + left, beats)
      if (end - from > nearly) (still[id] ??= []).push(`${rounded(from)} to ${rounded(end)}`)
      left -= end - from
      from = 0
      if (left <= nearly) break
    }
  }
  return still
}
