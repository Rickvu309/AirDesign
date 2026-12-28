import * as doom from "@airdesign/doom"
import { useCallback, useState } from "react"
import type { Announcement } from "@/components/ui/announcer"
import { toast } from "@/components/ui/toast"
import { slideListCopy } from "@/copy/slide-list-copy"
import { useOpenProduct } from "@/lib/open-product"
import { deleteSlides, duplicateSlides, type EditorClient } from "../deck-session/index"
import type { SlideKey } from "../slide-list/index"
import { type FilmCut, filmOf, type ReadLayers, readFilm } from "@/film-read/read-film"
import { orderWrites } from "./shot-order"
import type { FilmPlayer } from "@/film-watch/use-film-player"

export const focusShot = (keyboard: boolean) =>
  requestAnimationFrame(() =>
    document
      .querySelector<HTMLElement>('[data-film-shot] [aria-current="true"]')
      ?.focus({ preventScroll: true, focusVisible: keyboard }),
  )

export function useShotChanges({
  client,
  cuts,
  layers,
  seen,
  land,
}: {
  readonly client: EditorClient
  readonly cuts: readonly FilmCut[]
  readonly layers: ReadLayers | null
  readonly seen: (view: doom.Doom) => doom.Doom
  readonly land: FilmPlayer["land"]
}) {
  const words = slideListCopy[useOpenProduct()]
  const [said, setSaid] = useState<Announcement | null>(null)
  const say = useCallback((text: string) => setSaid((held) => ({ text, odd: !(held?.odd ?? true) })), [])
  const made = (writes: readonly doom.Write[]) => {
    if (writes.length === 0) return false
    const pushed = client.push(writes)
    return pushed.ok && !("unchanged" in pushed)
  }
  const landOn = (slide: doom.NodeId | undefined) => {
    const read = readFilm(seen(client.view()), layers)
    const film = filmOf(read)
    const index = read.cuts.findIndex((cut) => cut.slide === slide)
    if (film !== null && index !== -1) land(film, index)
  }
  const move = (from: number, place: number) => {
    if (made(orderWrites(client.view(), cuts, from, place))) say(words.moved(from + 1, place + 1))
  }
  const remove = (index: number, slide: doom.NodeId) => {
    const next = cuts[index + 1] ?? cuts[index - 1]
    if (next === undefined) {
      toast.refusal(words.lastSlide)
      return
    }
    const held = document.activeElement?.closest("[data-film-shot]") != null
    if (!made(deleteSlides(client.view(), [slide]))) return
    landOn(next.slide)
    if (held) focusShot(true)
    say(words.deleted(index + 1))
  }
  const copy = (index: number, slide: doom.NodeId) => {
    if (doom.slidesOf(client.view()).length >= doom.limits.slides) {
      toast.refusal(words.slideLimit(doom.limits.slides))
      return
    }
    const copied = duplicateSlides(client.view(), [slide], () => client.mint())
    if (doom.isRefusal(copied) || !made(copied.writes)) return
    landOn(copied.slides[0])
    say(words.duplicated(index + 1))
  }
  const change = (kind: SlideKey, index: number) => {
    const slide = cuts[index]?.slide
    if (slide === undefined) return
    if (kind === "clone") copy(index, slide)
    else if (kind === "remove") remove(index, slide)
    else {
      const place = kind === "up" ? index - 1 : index + 1
      if (cuts[place] !== undefined) move(index, place)
    }
  }
  return { said, say, move, change }
}
