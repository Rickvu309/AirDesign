import * as doom from "@airdesign/doom"
import { useMemo, useState } from "react"
import { filmShapeCopy } from "@/copy/film-shape-copy"
import { sameIds, useDoomSlice } from "@/lib/doom-slice"
import type { EditorClient } from "../deck-session/index"
import { shapeView } from "./shape-view"

const madeIn = (view: doom.Doom) => doom.shapeOf(doom.deckOf(view).size)
const holdsLayers = (view: doom.Doom) => doom.slidesOf(view).some((slide) => doom.propOf(slide, "timing") !== undefined)

export function useFilmShape(client: EditorClient) {
  const made = useDoomSlice(client, madeIn)
  const offered = useDoomSlice(client, holdsLayers)
  const [chosen, choose] = useState<doom.FilmShape | null>(null)
  const shape = offered ? (chosen ?? made) : made
  const other = shape === made ? null : shape
  const seen = useMemo(() => shapeView(other), [other])
  const named = (name: string) => (other === null ? name : filmShapeCopy.named(name, other))
  return { made, shape, other, offered, seen, choose, named }
}

export function useNewShape(client: EditorClient, choose: (shape: doom.FilmShape) => void, held: boolean) {
  const laid = useDoomSlice(client, doom.shapesIn, sameIds)
  const [known, setKnown] = useState(laid)
  if (held || known === laid) return
  setKnown(laid)
  const fresh = laid.find((each) => !known.includes(each))
  if (fresh !== undefined) choose(fresh)
}

export type FilmShapeChoice = ReturnType<typeof useFilmShape>
