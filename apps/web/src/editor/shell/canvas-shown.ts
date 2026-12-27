import * as doom from "@airdesign/doom"
import { deckLocale } from "@airdesign/render"
import { useMemo } from "react"
import type { Preview } from "../canvas-gestures/index"
import type { EditorClient } from "../deck-session/index"
import { useDesignShown } from "../design-panel/index"
import { liveWrites, usePhotoShown } from "../photo-edit/index"

const author: doom.Author = { kind: "person", id: "preview" }

export function useCanvasShown(
  client: EditorClient,
  view: doom.Doom,
  preview: Preview | null,
  textPreview: readonly doom.Write[],
) {
  const photo = usePhotoShown(client)
  const design = useDesignShown(client)
  const shown = useMemo(() => {
    const photoWrites = liveWrites(view, photo)
    const designWrites = design.filter(({ node }) => view.nodes.has(node))
    const edits = [
      ...(photoWrites.length === 0 ? [] : [{ once: "photo-preview", author, writes: photoWrites }]),
      ...(designWrites.length === 0 ? [] : [{ once: "design-preview", author, writes: designWrites }]),
      ...(preview === null ? [] : [{ once: "preview", author, writes: preview.writes }]),
      ...(textPreview.length === 0 ? [] : [{ once: "text-preview", author, writes: textPreview }]),
    ]
    if (edits.length === 0) return view
    const shown = doom.viewOf(view, edits)
    deckLocale(shown, { before: view, writes: edits.flatMap((edit) => edit.writes) })
    return shown
  }, [view, preview, textPreview, photo, design])
  return { shown, photo }
}
