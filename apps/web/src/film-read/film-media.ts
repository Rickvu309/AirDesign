import * as doom from "@airdesign/doom"
import { readViews } from "@/editing/use-asset-urls"
import { faceOf } from "./film-face"
import { iconOf } from "./film-icon"

export const filmMedia = (deck: string) => ({
  media: async (asset: string): Promise<Blob> => {
    const bytes = (await readViews(deck, [asset])).get(asset)
    if (bytes === undefined) throw new Error("a picture did not load")
    return new Blob([new Uint8Array(bytes)], { type: doom.mediaTypeOf(bytes) ?? "" })
  },
  face: faceOf,
  icon: iconOf,
})
