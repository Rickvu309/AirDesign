import * as doom from "@airdesign/doom"
import { fellBackFonts, prepareDoomFonts, retryFallenFonts, slowFonts } from "@airdesign/render"
import { useCallback, useMemo } from "react"
import { sameIds, useDoomSlice } from "@/lib/doom-slice"
import type { EditorClient } from "../deck-session/index"
import { type AnyFilm, filmOf, readFilm } from "@/film-read/read-film"
import { layersReader } from "@/film-read/read-layers"

const inOrder = ["wide", "tall", "square"] as const
const madeIn = (view: doom.Doom) => doom.shapeOf(doom.deckOf(view).size)

const patience = 15_000
const notable = 100

type InShape = { readonly film: AnyFilm; readonly lost: readonly string[] }

const shaped = (view: doom.Doom, shape: doom.FilmShape) => (shape === madeIn(view) ? view : doom.inShape(view, shape))

const slidesIn = (seen: doom.Doom) => doom.slidesOf(seen).map(({ id }) => id)

async function filmIn(view: doom.Doom, shape: doom.FilmShape): Promise<InShape> {
  const { layersShot } = await import("@airdesign/film/layers")
  const seen = shaped(view, shape)
  const slides = slidesIn(seen)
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

export async function filmOnceWhole(
  view: doom.Doom,
  shape: doom.FilmShape,
  onWait: (names: readonly string[]) => void,
): Promise<InShape | null> {
  const seen = shaped(view, shape)
  const missing = fellBackFonts(document, seen, slidesIn(seen), true)
  if (missing.length === 0) return null
  const tells = setTimeout(() => onWait(missing), notable)
  const ends = AbortSignal.timeout(patience)
  const ended = new Promise((resolve) => ends.addEventListener("abort", resolve, { once: true }))
  retryFallenFonts(document)
  try {
    let found = await filmIn(view, shape)
    while (found.lost.length > 0 && !ends.aborted) {
      const slow = slowFonts(document)
      if (slow === null) break
      await Promise.race([slow, ended])
      found = await filmIn(view, shape)
    }
    return found
  } finally {
    clearTimeout(tells)
  }
}

export function useFilmFormats(client: EditorClient) {
  const made = useDoomSlice(client, madeIn)
  const laid = useDoomSlice(client, doom.shapesIn, sameIds)
  const all = useMemo(() => inOrder.filter((each) => each === made || laid.includes(each)), [made, laid])
  const read = useCallback(
    (view: doom.Doom, onWait?: (names: readonly string[]) => void) =>
      Promise.all(
        all.map(async (each) => {
          const whole = onWait === undefined ? null : await filmOnceWhole(view, each, onWait)
          return { shape: each, ...(whole ?? (await filmIn(view, each))) }
        }),
      ),
    [all],
  )
  return { made, all, read }
}

export type FilmFormats = ReturnType<typeof useFilmFormats>
