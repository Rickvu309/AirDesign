import * as doom from "@airdesign/doom"
import { fellBackFonts, prepareDoomFonts } from "@airdesign/render"
import { useCallback, useMemo } from "react"
import { sameIds, useDoomSlice } from "@/lib/doom-slice"
import type { EditorClient } from "../deck-session/index"
import { type AnyFilm, filmOf, readFilm } from "@/film-read/read-film"
import { layersReader } from "@/film-read/read-layers"

const inOrder = ["wide", "tall", "square"] as const
const madeIn = (view: doom.Doom) => doom.shapeOf(doom.deckOf(view).size)

async function filmIn(
  view: doom.Doom,
  shape: doom.FilmShape,
): Promise<{ readonly film: AnyFilm; readonly lost: readonly string[] }> {
  const { layersShot } = await import("@airdesign/film/layers")
  const seen = shape === madeIn(view) ? view : doom.inShape(view, shape)
  const slides = doom.slidesOf(seen).map(({ id }) => id)
  const fonts = await prepareDoomFonts(document, seen, slides, [], true)
  if (typeof fonts === "string") throw new Error("a typeface did not load")
  try {
    const film = filmOf(readFilm(seen, layersReader(layersShot, fonts.measure, new Map())))
    if (film === null) throw new Error("the film has no shots")
    return { film, lost: fellBackFonts(document, seen, slides) }
  } finally {
    fonts.release()
  }
}

export function useFilmFormats(client: EditorClient) {
  const made = useDoomSlice(client, madeIn)
  const laid = useDoomSlice(client, doom.shapesIn, sameIds)
  const all = useMemo(() => inOrder.filter((each) => each === made || laid.includes(each)), [made, laid])
  const read = useCallback(
    (view: doom.Doom) => Promise.all(all.map(async (each) => ({ shape: each, ...(await filmIn(view, each)) }))),
    [all],
  )
  return { made, all, read }
}

export type FilmFormats = ReturnType<typeof useFilmFormats>
