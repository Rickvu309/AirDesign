import type { NodeId, Timing } from "@airdesign/doom"
import type { ShotTimes, timesIn } from "@airdesign/film/layers"
import { useEffect, useMemo, useState } from "react"
import { type FilmCut, isPhotoCut } from "@/film-read/read-film"

export type Times = readonly (ShotTimes | undefined)[]

const none: Times = []

export function useShotTimes(
  cuts: readonly FilmCut[],
  bpm: number | undefined,
  storedOf: (slide: NodeId) => Timing | undefined,
): Times {
  const layered = cuts.some((cut) => !isPhotoCut(cut))
  const [read, setRead] = useState<{ readonly timesIn: typeof timesIn } | null>(null)
  useEffect(() => {
    if (!layered || read !== null) return
    let left = false
    import("@airdesign/film/layers").then(
      ({ timesIn }) => {
        if (!left) setRead({ timesIn })
      },
      () => undefined,
    )
    return () => {
      left = true
    }
  }, [layered, read])
  return useMemo(
    () =>
      read === null || !layered || bpm === undefined
        ? none
        : read.timesIn(
            cuts.map((cut) => (isPhotoCut(cut) ? undefined : cut.directed)),
            bpm,
            cuts.map(({ slide }) => storedOf(slide)),
          ),
    [read, layered, cuts, bpm, storedOf],
  )
}
