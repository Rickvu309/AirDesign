import * as doom from "@airdesign/doom"
import type { layersShot } from "@airdesign/film/layers"
import { deckLocale, useDoomMeasure, waitForDoomFonts } from "@airdesign/render"
import { useCallback, useEffect, useMemo, useState } from "react"
import { typefaceWait } from "@/film-first/use-lost-typefaces"
import { type LiveView, useDoomSlice } from "@/lib/doom-slice"
import { hasLayers, readFilm, sameFilm } from "@/film-read/read-film"
import { type KeptCuts, layersReader } from "@/film-read/read-layers"

const wholeView = (view: doom.Doom) => view
const sameLocale = (held: doom.Doom, next: doom.Doom) => deckLocale(held) === deckLocale(next)
const firstSlide = (view: doom.Doom) => doom.slidesOf(view)[0]?.id

type Loaded = { readonly plan: typeof layersShot } | "failed" | null

function useLayers(client: LiveView) {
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
  const kept = useMemo<{ readonly client: LiveView; readonly cuts: KeptCuts }>(
    () => ({ client, cuts: new Map() }),
    [client],
  )
  const layers = useMemo(
    () => (loaded === null || loaded === "failed" ? null : layersReader(loaded.plan, measure, kept.cuts)),
    [loaded, measure, kept],
  )
  const trial = useMemo(
    () => (loaded === null || loaded === "failed" ? null : layersReader(loaded.plan, measure, new Map())),
    [loaded, measure],
  )
  return { layers, trial, failed: loaded === "failed", retry: () => setLoaded(null) }
}

const asMade = (view: doom.Doom) => view

export function useFilmRead(client: LiveView, seen: (view: doom.Doom) => doom.Doom = asMade) {
  const { layers, trial, failed, retry } = useLayers(client)
  const select = useCallback((view: doom.Doom) => readFilm(seen(view), layers), [layers, seen])
  const now = useDoomSlice(client, select, sameFilm)
  const [opened, setOpened] = useState(!now.waits)
  if (!opened && !now.waits) setOpened(true)
  useEffect(() => {
    if (!now.waits || layers === null) return
    let left = false
    const view = seen(client.view())
    const slides = doom.slidesOf(view).map(({ id }) => id)
    void waitForDoomFonts(document, view, slides, true, typefaceWait)
      .catch(() => false)
      .then(() => {
        if (!left) setOpened(true)
      })
    return () => {
      left = true
    }
  }, [now, layers, client, seen])
  const lost = failed && now.waits
  return { read: now, layers, trial, opening: !opened && !lost, failed: lost, retry }
}
