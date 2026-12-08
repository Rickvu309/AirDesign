import * as doom from "@airdesign/doom"
import { sameSlideView } from "@airdesign/render"
import { useCallback } from "react"
import { sameIds, useDoomSlice } from "@/lib/doom-slice"
import type { EditorClient } from "./use-deck"

type CanvasView = { readonly view: doom.Doom; readonly slides: readonly doom.NodeId[] }

const canvasView = (view: doom.Doom): CanvasView => ({ view, slides: doom.slidesOf(view).map((each) => each.id) })

export function useCanvasView(client: EditorClient, slide: doom.NodeId): CanvasView {
  const same = useCallback(
    (held: CanvasView, next: CanvasView) =>
      sameSlideView(held.view, next.view, slide) && sameIds(held.slides, next.slides),
    [slide],
  )
  return useDoomSlice(client, canvasView, same)
}
