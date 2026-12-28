import type { Doom } from "@airdesign/doom"
import type { layersShot, ShotTimes, timesIn } from "@airdesign/film/layers"
import { useEffect, useMemo, useState } from "react"
import { type FilmCut, isPhotoCut } from "@/film-read/read-film"
import { saidOf, type ShotAsMade } from "./shot-memory"

type Times = readonly (ShotTimes | undefined)[]
type Read = { readonly timesIn: typeof timesIn; readonly layersShot: typeof layersShot }

const none: Times = []
const nothing = { times: none, present: none }

export function useShotTimes(
  cuts: readonly FilmCut[],
  bpm: number | undefined,
  { shots, stood }: { readonly shots: readonly ShotAsMade[]; readonly stood: Doom },
): { readonly times: Times; readonly present: Times } {
  const layered = cuts.some((cut) => !isPhotoCut(cut))
  const [read, setRead] = useState<Read | null>(null)
  useEffect(() => {
    if (!layered || read !== null) return
    let left = false
    import("@airdesign/film/layers").then(
      ({ timesIn, layersShot }) => {
        if (!left) setRead({ timesIn, layersShot })
      },
      () => undefined,
    )
    return () => {
      left = true
    }
  }, [layered, read])
  return useMemo(() => {
    if (read === null || !layered || bpm === undefined) return nothing
    const directed = cuts.map((cut, at) => {
      if (isPhotoCut(cut)) return undefined
      if (!shots[at]!.shortened) return cut.directed
      return read.layersShot(stood, cut.slide, cut.directed.layers)?.directed ?? cut.directed
    })
    const said = cuts.map(({ slide }, at) => saidOf(shots[at]!, slide, "timing"))
    const times = read.timesIn(directed, bpm, said)
    if (!shots.some(({ shortened }) => shortened)) return { times, present: times }
    const now = cuts.map((cut) => (isPhotoCut(cut) ? undefined : cut.directed))
    return { times, present: read.timesIn(now, bpm) }
  }, [read, layered, cuts, bpm, shots, stood])
}
