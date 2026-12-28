import { asPlayed, type Film, type FilmShot, isFlat } from "../film.js"

export type Trial = {
  readonly after: (was: Film<FilmShot>, is: Film<FilmShot>) => Trial | null
  readonly shownFor: (shot: FilmShot) => FilmShot | null
}

export function trialOf(film: Film<FilmShot>, changed: FilmShot): Trial {
  const shots = film.shots.map((each) => (each.id === changed.id ? changed : each))
  const seen = new Map<string, FilmShot | null>()
  const played = (id: string) => {
    const own = shots.find((each) => each.id === id)
    return own === undefined ? null : asPlayed({ ...film, shots }, own)
  }
  return {
    after(was, is) {
      const [old, own] = [was, is].map((each) => each.shots.find(({ id }) => id === changed.id))
      return own !== undefined && old === own ? trialOf(is, changed) : null
    },
    shownFor(shot) {
      if (!isFlat(shot) || ![shot, shot.before, shot.next].some((each) => each?.id === changed.id)) return null
      const known = seen.get(shot.id)
      const found = known === undefined ? played(shot.id) : known
      seen.set(shot.id, found)
      return found
    },
  }
}
