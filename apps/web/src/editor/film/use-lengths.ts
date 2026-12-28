import * as doom from "@airdesign/doom"
import { useCallback, useMemo, useState } from "react"
import { type AnyFilm, type FilmCut, isPhotoCut } from "@/film-read/read-film"
import type { EditorClient } from "../deck-session/index"
import { type Lengths, type Times, useShotTimes } from "../film-time/index"
import { lengthWrites } from "./film-writes"

export type FilmDraft = { readonly lengths: Lengths; readonly span: number }

function drafted(film: AnyFilm, cuts: readonly FilmCut[], times: Times, { lengths }: FilmDraft): AnyFilm {
  const shots = new Map<string, AnyFilm["shots"][number]>()
  let before: Parameters<NonNullable<Times[number]>["paced"]>[1]
  for (const [at, cut] of cuts.entries()) {
    const beats = lengths.get(cut.slide) ?? cut.shot.beats
    if (isPhotoCut(cut)) {
      before = undefined
      shots.set(cut.slide, { ...cut.shot, beats })
      continue
    }
    const made = beats < cut.shot.beats ? times[at]?.paced(beats, before) : undefined
    before = made?.directed ?? cut.directed
    shots.set(cut.slide, made?.shot ?? (beats === cut.shot.beats ? cut.shot : { ...cut.shot, beats }))
  }
  const [first, ...rest] = film.shots
  const now = (shot: AnyFilm["shots"][number]) => shots.get(shot.id) ?? shot
  return { ...film, shots: [now(first), ...rest.map(now)] }
}

export function useLengths(client: EditorClient, cuts: readonly FilmCut[], film: AnyFilm | null, viewOnly: boolean) {
  const storedOf = useCallback((slide: doom.NodeId) => doom.propOf(client.view().nodes.get(slide), "timing"), [client])
  const times = useShotTimes(cuts, film?.bpm, storedOf)
  const [held, setDraft] = useState<FilmDraft | null>(null)
  const slides = new Set<doom.NodeId>(cuts.map(({ slide }) => slide))
  const draft = held !== null && !viewOnly && [...held.lengths.keys()].every((slide) => slides.has(slide)) ? held : null
  if (held !== null && draft === null) setDraft(null)
  const shown = useMemo(
    () => (film === null || draft === null ? film : drafted(film, cuts, times, draft)),
    [film, cuts, times, draft],
  )
  const onLength = (lengths: Lengths) => {
    const view = client.view()
    const writes = cuts.flatMap((cut, at) => {
      const beats = lengths.get(cut.slide)
      return beats === undefined || beats === cut.shot.beats ? [] : lengthWrites(view, cut, beats, times[at])
    })
    if (writes.length > 0) client.push(writes)
  }
  return { times, draft, shown, onDraft: setDraft, onLength }
}
