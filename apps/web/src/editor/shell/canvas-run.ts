import * as doom from "@airdesign/doom"
import { placedPictures } from "@airdesign/taste"
import { useEffect, useLayoutEffect, useMemo, useRef } from "react"
import type { SlideGeometry } from "@/editing/slide-geometry"
import {
  iconIntent,
  iconSwapIntents,
  insertionTarget,
  type ActionRun,
  type Size,
  type StoredLogo,
} from "../canvas-gestures/index"
import { intentWrites, type EditorClient, type Selection } from "../deck-session/index"
import { layerActionOptions } from "./layer-actions"

export function useCanvasRun(args: {
  readonly client: EditorClient
  readonly view: doom.Doom
  readonly geometry: SlideGeometry
  readonly measure: doom.Measure | null
  readonly selection: Selection
  readonly slide: doom.NodeId
  readonly size: Size
  readonly onSelection: (next: Selection) => void
  readonly pictures: {
    readonly add: (file: File, name?: string) => void
    readonly assetUrl: (asset: string) => string | undefined
    readonly reuse: (asset: string, name: string) => void
  }
  readonly onExport: (format: "pdf" | "pptx") => void
}): ActionRun {
  const { client, view, geometry, measure, selection, slide, size, onSelection, pictures, onExport } = args
  const inserts = {
    icon(name: string) {
      const swapped = iconSwapIntents(view, selection.ids, name)
      if (swapped !== null) {
        const made = intentWrites(view, swapped)
        if (made !== null) client.push(made.writes)
        return
      }
      const { parent, inside, anchor } = insertionTarget(view, { slide, size, geometry, selected: selection.ids })
      const id = client.mint()
      const made = intentWrites(view, [iconIntent(view, parent, name, inside, anchor)], { mint: () => id })
      if (made !== null && client.push(made.writes).ok) onSelection({ ids: [id], inside: null })
    },
    picture(file: File, name?: string) {
      pictures.add(file, name)
    },
    stored(): readonly StoredLogo[] {
      return placedPictures(client.view())
        .filter((picture) => picture.name !== "")
        .map(({ asset, name }) => ({ asset, name, url: pictures.assetUrl(asset) }))
    },
    reuse(asset: string, name: string) {
      pictures.reuse(asset, name)
    },
    layers() {
      return layerActionOptions({ client, view, geometry, measure, selection, slide, onSelection })
    },
  }

  const latestInserts = useRef(inserts)
  useLayoutEffect(() => {
    latestInserts.current = inserts
  })
  const latestExport = useRef(onExport)
  useEffect(() => {
    latestExport.current = onExport
  })
  return useMemo(
    () => ({
      icon: (name: string) => latestInserts.current.icon(name),
      picture: (file: File, name?: string) => latestInserts.current.picture(file, name),
      stored: () => latestInserts.current.stored(),
      reuse: (asset: string, name: string) => latestInserts.current.reuse(asset, name),
      exportAs: (format: "pdf" | "pptx") => latestExport.current(format),
      layers: () => latestInserts.current.layers(),
    }),
    [],
  )
}
