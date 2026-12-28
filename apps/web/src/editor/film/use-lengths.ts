import * as doom from "@airdesign/doom"
import { useCallback, useMemo, useState } from "react"
import { type AnyFilm, type FilmCut, isPhotoCut } from "@/film-read/read-film"
import type { EditorClient } from "../deck-session/index"
import { type Lengths, type ShotAsMade, shotMemory, type Times, useShotTimes } from "../film-time/index"
import { lastingAs, lengthWrites, roomIn } from "./film-writes"

export type FilmDraft = { readonly lengths: Lengths; readonly span: number }

function drafted(
  film: AnyFilm,
  cuts: readonly FilmCut[],
  shots: readonly ShotAsMade[],
  { lengths }: FilmDraft,
): AnyFilm {
  const made = new Map<string, AnyFilm["shots"][number]>()
  let before: Parameters<NonNullable<Times[number]>["paced"]>[1]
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

export function useLengths(client: EditorClient, cuts: readonly FilmCut[], film: AnyFilm | null, viewOnly: boolean) {
  const storedOf = useCallback((slide: doom.NodeId) => doom.propOf(client.view().nodes.get(slide), "timing"), [client])
  const read = useShotTimes(cuts, film?.bpm, storedOf)
  const [memory] = useState(shotMemory)
  const shots = useMemo(
    () => cuts.map(({ slide }, at) => memory.asMade(client.view(), slide, read[at])),
    [client, cuts, memory, read],
  )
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
      const asMade = memory.asMade(view, cut.slide, read[at])
      const writes = beats === undefined ? [] : lengthWrites(view, cut, beats, asMade)
      return writes.length === 0 ? [] : [{ slide: cut.slide, asMade, writes }]
    })
    if (changed.length === 0) return
    for (const { slide, asMade, writes } of changed) memory.keep(view, slide, asMade, writes)
    client.push(changed.flatMap(({ writes }) => writes))
  }
  const rooms = cuts.map((cut, at) => roomIn(cut, shots[at]!, film?.bpm ?? 120))
  return { rooms, times: shots.map(({ times }) => times), draft, shown, onDraft: setDraft, onLength }
}
