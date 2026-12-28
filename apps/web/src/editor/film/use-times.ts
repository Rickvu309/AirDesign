import type { EditorClient } from "../deck-session/index"
import { useMoments } from "../film-moments/index"
import { useLengths } from "./use-lengths"

export function useTimes(client: EditorClient, given: Parameters<typeof useLengths>[1]) {
  const { shown: film, ...lengths } = useLengths(client, given)
  const { shown, ...moments } = useMoments(client, {
    cuts: given.cuts,
    times: lengths.present,
    film,
    viewOnly: given.viewOnly,
  })
  return { lengths, moments, shown, draft: lengths.draft ?? moments.held }
}
export type FilmTimes = ReturnType<typeof useTimes>
