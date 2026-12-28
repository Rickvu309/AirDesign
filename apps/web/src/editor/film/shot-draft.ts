import type { AnyFilm, FilmCut } from "@/film-read/read-film"
import type { FilmDraft } from "./film-timeline"

export function drafted(film: AnyFilm, draft: FilmDraft): AnyFilm {
  const [first, ...rest] = film.shots
  const lasts = (shot: AnyFilm["shots"][number]) => (shot.id === draft.slide ? { ...shot, beats: draft.beats } : shot)
  return { ...film, shots: [lasts(first), ...rest.map(lasts)] }
}

export const stillThere = (draft: FilmDraft, cuts: readonly FilmCut[]) =>
  cuts.some(({ slide }) => slide === draft.slide)
