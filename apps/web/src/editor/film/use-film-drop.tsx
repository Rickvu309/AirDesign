import type * as doom from "@airdesign/doom"
import { useRef, useState } from "react"
import { filmCopy } from "@/copy/film-copy"
import { useLatestCallback } from "../slide-list/index"
import { FilmDrop } from "./film-drop"
import type { FilmPhotos } from "./use-film-photos"
import { usePhotoDrop } from "./use-photo-drop"

type Take = (files: readonly File[]) => void
type Give = (files: readonly File[], late: boolean) => void

export function useFilmDrop(
  photos: Pick<FilmPhotos, "swapping" | "swapScreen">,
  { take, give, words }: { readonly take: Take | null; readonly give: Give; readonly words: string },
) {
  const [aimed, setAimed] = useState<doom.NodeId | null>(null)
  const screen = useRef<doom.NodeId | null>(null)
  const onAim = useLatestCallback((node: doom.NodeId | null) => {
    screen.current = node === null || photos.swapping.has(node) ? null : node
    setAimed(screen.current)
  })
  const dropped = (files: readonly File[]) => {
    const node = screen.current
    onAim(null)
    const [file, ...more] = files
    if (node === null || file === undefined || more.length > 0 || !file.type.startsWith("image/")) return take?.(files)
    void photos.swapScreen(node, file).then((end) => {
      if (end === "elsewhere") give(files, true)
    })
  }
  const { drop, over } = usePhotoDrop(take === null ? null : dropped)
  const { screens } = filmCopy
  return {
    drop,
    aimed,
    onAim,
    mark: over ? (
      <FilmDrop words={aimed === null ? words : screens.drop} aimed={aimed !== null} />
    ) : photos.swapping.size > 0 ? (
      <FilmDrop words={screens.swapping} aimed />
    ) : null,
  }
}
