import * as doom from "@airdesign/doom"
import { filmMedia } from "@/film-read/film-media"
import type { FilmFiles } from "./use-film-player"

export const servedFiles = (urlOf: (asset: string) => string | undefined): FilmFiles => ({
  ...filmMedia(""),
  async media(asset) {
    const url = urlOf(asset)
    const answer = url === undefined ? undefined : await fetch(url)
    if (answer?.ok !== true) throw new Error("a file of the film did not load")
    const bytes = new Uint8Array(await answer.arrayBuffer())
    return new Blob([bytes], { type: doom.mediaTypeOf(bytes) ?? "" })
  },
})
