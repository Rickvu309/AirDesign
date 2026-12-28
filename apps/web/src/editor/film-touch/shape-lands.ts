import * as doom from "@airdesign/doom"
import type { Lost } from "@airdesign/film/layers"
import { type FilmCut, isPhotoCut, readFilm, type ReadLayers } from "@/film-read/read-film"
import { after } from "./film-edit"
import type { Changed } from "./shape-change"

export type LostIn = {
  readonly shape: doom.FilmShape
  readonly into: readonly doom.FilmShape[]
  readonly from: doom.FilmShape
  readonly why: Lost
}

const tempo = 120
const directedIn = (cuts: readonly FilmCut[]) => cuts.map((cut) => (isPhotoCut(cut) ? undefined : cut.directed))

export async function landing(layers: ReadLayers | null) {
  const { lostAt } = await import("@airdesign/film/layers")
  return (
    view: doom.Doom,
    writes: readonly doom.Write[],
    changed: Changed,
    shapes: readonly doom.FilmShape[],
  ): Omit<LostIn, "from"> | null => {
    const [moved, next] = [new Set<string>(changed.keys()), after(view, writes, "lands")]
    for (const shape of shapes) {
      const [was, now] = [view, next].map((each) => readFilm(doom.inShape(each, shape), layers)) as [
        ReturnType<typeof readFilm>,
        ReturnType<typeof readFilm>,
      ]
      for (const slide of new Set([...changed.values()].map((place) => place.slide))) {
        const at = was.cuts.findIndex((cut) => cut.slide === slide)
        const why = lostAt(directedIn(was.cuts), directedIn(now.cuts), at, was.wide?.bpm ?? tempo, moved)
        if (why !== null) return { shape, into: shapes, why }
      }
    }
    return null
  }
}
