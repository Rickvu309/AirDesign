import type { AnyFilm } from "@/film-read/read-film"
import type { FilmPlace } from "./film-time"

type FlatShot = Extract<AnyFilm["shots"][number], { readonly layers: unknown }>
type Change = { readonly was: FlatShot; readonly now: FlatShot }

const shotIn = ({ shots }: AnyFilm, id: string) => shots.find((shot) => shot.id === id && shot.skipped !== true)
const flatIn = (film: AnyFilm, id: string) => {
  const shot = shotIn(film, id)
  return shot !== undefined && "layers" in shot ? shot : null
}

export function shotChanges() {
  const old = new Map<string, FlatShot | null>()
  let played: readonly string[] = []
  return {
    written(film: AnyFilm | null, shots: readonly string[]) {
      for (const id of shots) if (!old.has(id)) old.set(id, film === null ? null : flatIn(film, id))
    },
    played(shots: readonly string[]) {
      played = [...played.filter((id) => !shots.includes(id)), ...shots]
    },
    take(film: AnyFilm): readonly Change[] {
      const isNew = old.get(played.at(-1) ?? "") === null
      const all = played.flatMap((id) => {
        const [was, now] = [old.get(id) ?? null, flatIn(film, id)]
        old.delete(id)
        return was === null || now === null ? [] : [{ was, now }]
      })
      played = []
      return isNew ? [] : all
    },
    forget() {
      old.clear()
      played = []
    },
  }
}

export async function changePlace(
  film: AnyFilm,
  changes: readonly Change[],
  rests: FilmPlace,
): Promise<FilmPlace | null> {
  if (changes.length === 0) return null
  const { changeSeenAt } = await import("@airdesign/film/layers")
  const seen = changeSeenAt(film, changes, { shot: rests.shot, beat: rests.beats })
  return seen === null ? null : { shot: seen.shot, beats: seen.beat }
}
