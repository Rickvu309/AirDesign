import { startTransition, useCallback, useState } from "react"
import * as doom from "@airdesign/doom"
import { measureDoom } from "@airdesign/render"
import { readLayoutPictures, warmLayoutPictures, type LayoutPictureSource } from "./layout-pictures"
import { useDoomSlice, type LiveView } from "@/lib/doom-slice"

type Look = {
  readonly theme: doom.Theme
  readonly size: ReturnType<typeof doom.deckOf>["size"]
  readonly fills: readonly doom.Paint[] | undefined
}

const sameLook = (held: Look, next: Look) =>
  held.theme === next.theme && held.size === next.size && held.fills === next.fills

export function useLayoutPictures(client: LiveView, slide: doom.NodeId | undefined): LayoutPictureSource {
  const look = useCallback(
    (view: doom.Doom): Look => ({
      ...doom.deckOf(view),
      fills: slide === undefined ? undefined : doom.propOf(view.nodes.get(slide), "fills"),
    }),
    [slide],
  )
  const { theme, size, fills } = useDoomSlice(client, look, sameLook)
  const pictures = typeof document === "undefined" ? null : readLayoutPictures(theme, size, fills)
  const [, refresh] = useState(0)
  const warm = useCallback(() => {
    if (typeof document === "undefined") return
    void warmLayoutPictures(theme, size, fills, (value) => measureDoom(document, value)).then(
      () => startTransition(() => refresh((tick) => tick + 1)),
      () => undefined,
    )
  }, [theme, size, fills])
  return { pictures, size, warm }
}
