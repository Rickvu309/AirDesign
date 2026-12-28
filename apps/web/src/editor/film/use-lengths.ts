import * as doom from "@airdesign/doom"
import type { ShotTimes } from "@airdesign/film/layers"
import { useMemo, useState } from "react"
import { type AnyFilm, type FilmCut, isPhotoCut } from "@/film-read/read-film"
import type { EditorClient } from "../deck-session/index"
import { type Lengths, type ShotAsMade, shotMemory, standing, useShotTimes } from "../film-time/index"
import { lastingAs, lengthWrites, roomIn } from "./film-writes"

export type FilmDraft = { readonly lengths: Lengths; readonly span: number }

function drafted(
  film: AnyFilm,
  cuts: readonly FilmCut[],
  shots: readonly ShotAsMade[],
  { lengths }: FilmDraft,
): AnyFilm {
  const made = new Map<string, AnyFilm["shots"][number]>()
  let before: Parameters<ShotTimes["paced"]>[1]
  for (const [at, cut] of cuts.entries()) {
    const beats = lengths.get(cut.slide) ?? cut.shot.beats
    if (isPhotoCut(cut)) {
      before = undefined
      made.set(cut.slide, beats === cut.shot.beats ? cut.shot : lastingAs(cut, shots[at]!, beats))
      continue
    }
    const paced = beats === cut.shot.beats ? undefined : shots[at]!.times?.paced(beats, before)
    before = paced?.directed ?? cut.directed
    made.set(cut.slide, paced?.shot ?? { ...cut.shot, beats })
  }
  const [first, ...rest] = film.shots
  const now = (shot: AnyFilm["shots"][number]) => made.get(shot.id) ?? shot
  return { ...film, shots: [now(first), ...rest.map(now)] }
}

export function useLengths(
  client: EditorClient,
  {
    cuts,
    film,
    seen,
    viewOnly,
  }: {
    readonly cuts: readonly FilmCut[]
    readonly film: AnyFilm | null
    readonly seen: (view: doom.Doom) => doom.Doom
    readonly viewOnly: boolean
  },
) {
  const [memory] = useState(shotMemory)
  const made = useMemo(() => {
    const view = client.view()
    const shots = cuts.map(({ slide }) => memory.asMade(view, slide))
    return { shots, stood: seen(standing(view, shots)) }
  }, [client, cuts, memory, seen])
  const { times, present } = useShotTimes(cuts, film?.bpm, made)
  const shots = useMemo(() => made.shots.map((shot, at) => ({ ...shot, times: times[at] })), [made, times])
  const [held, setDraft] = useState<FilmDraft | null>(null)
  const slides = new Set<doom.NodeId>(cuts.map(({ slide }) => slide))
  const draft = held !== null && !viewOnly && [...held.lengths.keys()].every((slide) => slides.has(slide)) ? held : null
  if (held !== null && draft === null) setDraft(null)
  const shown = useMemo(
    () => (film === null || draft === null ? film : drafted(film, cuts, shots, draft)),
    [film, cuts, shots, draft],
  )
  const onLength = (lengths: Lengths) => {
    const view = client.view()
    const changed = cuts.flatMap((cut, at) => {
      const beats = lengths.get(cut.slide)
      const asMade = { ...memory.asMade(view, cut.slide), times: times[at] }
      const writes = beats === undefined ? [] : lengthWrites(view, cut, beats, asMade)
      return writes.length === 0 ? [] : [{ slide: cut.slide, asMade, writes }]
    })
    if (changed.length === 0) return
    for (const { slide, asMade, writes } of changed) memory.keep(view, slide, asMade, writes)
    client.push(changed.flatMap(({ writes }) => writes))
  }
  const rooms = cuts.map((cut, at) => roomIn(cut, shots[at]!, film?.bpm ?? 120))
  return { rooms, times, present, draft, shown, onDraft: setDraft, onLength }
}
