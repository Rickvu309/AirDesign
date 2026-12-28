import * as doom from "@airdesign/doom"
import type { layersShot } from "@airdesign/film/layers"
import { deckLocale, useDoomMeasure, waitForDoomFonts } from "@airdesign/render"
import { useCallback, useEffect, useMemo, useState } from "react"
import { useDoomSlice } from "@/lib/doom-slice"
import type { EditorClient } from "../deck-session/index"
import { hasLayers, readFilm, sameFilm } from "@/film-read/read-film"
import { type KeptCuts, layersReader } from "@/film-read/read-layers"

const wholeView = (view: doom.Doom) => view
const sameLocale = (held: doom.Doom, next: doom.Doom) => deckLocale(held) === deckLocale(next)
const firstSlide = (view: doom.Doom) => doom.slidesOf(view)[0]?.id

type Loaded = { readonly plan: typeof layersShot } | "failed" | null

function useLayers(client: EditorClient) {
  const layered = useDoomSlice(client, hasLayers)
  const slide = useDoomSlice(client, firstSlide)
  const measure = useDoomMeasure(useDoomSlice(client, wholeView, sameLocale), layered ? slide : undefined)
  const [loaded, setLoaded] = useState<Loaded>(null)
  useEffect(() => {
    if (!layered || loaded !== null) return
    let left = false
    void import("@airdesign/film/layers")
      .then(({ layersShot }): Loaded => ({ plan: layersShot }))
      .catch((): Loaded => "failed")
      .then((now) => {
        if (!left) setLoaded(now)
      })
    return () => {
      left = true
    }
  }, [layered, loaded])
  const kept = useMemo<{ readonly client: EditorClient; readonly cuts: KeptCuts }>(
    () => ({ client, cuts: new Map() }),
    [client],
  )
  const layers = useMemo(
    () => (loaded === null || loaded === "failed" ? null : layersReader(loaded.plan, measure, kept.cuts)),
    [loaded, measure, kept],
  )
  return { layers, failed: loaded === "failed", retry: () => setLoaded(null) }
}

export function useFilmRead(client: EditorClient, seen: (view: doom.Doom) => doom.Doom) {
  const { layers, failed, retry } = useLayers(client)
  const select = useCallback((view: doom.Doom) => readFilm(seen(view), layers), [layers, seen])
  const now = useDoomSlice(client, select, sameFilm)
  const [opened, setOpened] = useState(!now.waits)
  if (!opened && !now.waits) setOpened(true)
  useEffect(() => {
    if (!now.waits || layers === null) return
    let left = false
    const view = seen(client.view())
    const slides = doom.slidesOf(view).map(({ id }) => id)
    void waitForDoomFonts(document, view, slides, true)
      .catch(() => false)
      .then(() => {
        if (!left) setOpened(true)
      })
    return () => {
      left = true
    }
  }, [now, layers, client, seen])
  const lost = failed && now.waits
  return { read: now, layers, opening: !opened && !lost, failed: lost, retry }
}
