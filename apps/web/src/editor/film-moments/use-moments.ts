import type { NodeId } from "@airdesign/doom"
import type { ShotTimes } from "@airdesign/film/layers"
import { useMemo, useState } from "react"
import { type AnyFilm, type FilmCut, isPhotoCut } from "@/film-read/read-film"
import type { EditorClient } from "../deck-session/index"
import { type HeldMoment, momentWrites, shiftOf } from "./moment-pull"

type Given = {
  readonly cuts: readonly FilmCut[]
  readonly times: readonly (ShotTimes | undefined)[]
  readonly film: AnyFilm | null
  readonly viewOnly: boolean
}

export function useMoments(client: EditorClient, { cuts, times, film, viewOnly }: Given) {
  const [asked, setHeld] = useState<{ readonly moment: HeldMoment; readonly cuts: readonly FilmCut[] } | null>(null)
  const held = asked !== null && asked.cuts === cuts && !viewOnly ? asked.moment : null
  if (asked !== null && held === null) setHeld(null)
  const at = cuts.findIndex(({ slide }) => slide === held?.slide)
  const shift = useMemo(() => {
    const own = times[at]
    return held === null || own === undefined ? undefined : shiftOf(own, held)
  }, [held, times, at])
  const shown = useMemo(() => {
    if (film === null || shift === undefined) return film
    const before = cuts[at - 1]
    const shot = shift.shot(before === undefined || isPhotoCut(before) ? undefined : before.directed)
    const [first, ...rest] = film.shots.map((each) => (each.id === shot.id ? shot : each))
    return { ...film, shots: [first!, ...rest] } as AnyFilm
  }, [film, cuts, at, shift])
  return {
    held: held && { ...held, lines: shift?.lines ?? [] },
    shown,
    onHold: (moment: HeldMoment | null) => setHeld(moment && { moment, cuts }),
    onMoved: (slide: NodeId, index: number, kind: HeldMoment["kind"], value: number) => {
      setHeld(null)
      const own = times[cuts.findIndex((cut) => cut.slide === slide)]
      const moved = own && shiftOf(own, { slide, index, kind, value, past: 0 })
      const writes = moved === undefined ? [] : momentWrites(client.view(), slide, moved)
      if (writes.length > 0) client.push(writes)
    },
  }
}
export type Moments = ReturnType<typeof useMoments>
