import { deckTexts, slidesOf } from "@airdesign/doom"
import { dictionariesFor } from "@airdesign/fonts"
import type { DoomRemote, DoomView, openDoomView } from "@airdesign/live"
import { warmDoomFonts } from "@airdesign/render"
import { useEffect, useState } from "react"

export type ViewOpening<Deck extends DoomView = DoomView> =
  | { readonly status: "loading" }
  | { readonly status: "missing" | "unavailable" | "signed-out" | "newer" }
  | { readonly status: "ready"; readonly deck: Deck; readonly outdated: boolean }

type Refused = Exclude<Awaited<ReturnType<typeof openDoomView>>, { readonly ok: true }>

export type OpenDeck<Deck extends DoomView> = (
  remote: DoomRemote,
  id: string,
) => Promise<Refused | { readonly ok: true; readonly deck: Deck }>

const dictionaryWait = 1_000

async function readDictionaries(deck: DoomView): Promise<void> {
  const view = deck.view()
  if (dictionariesFor([...deckTexts(view)].join(" ")).length === 0) return
  const slides = slidesOf(view).map((slide) => slide.id)
  await warmDoomFonts(document, view, slides, dictionaryWait).catch(() => undefined)
}

export function useViewDeck<Deck extends DoomView>(
  id: string,
  remote: DoomRemote,
  open: OpenDeck<Deck>,
  closed?: AbortSignal,
  newer?: () => void,
): ViewOpening<Deck> {
  const [opening, setOpening] = useState<ViewOpening<Deck>>({ status: "loading" })
  useEffect(() => {
    const stop = new AbortController()
    const following = closed === undefined ? stop.signal : AbortSignal.any([stop.signal, closed])
    void open(remote, id).then(
      async (opened) => {
        if (following.aborted) return
        if (!opened.ok) {
          if (opened.refusal === "newer") newer?.()
          if (opened.refusal === "deck" || opened.refusal === "owner") setOpening({ status: "missing" })
          else if (opened.refusal === "newer") setOpening({ status: "newer" })
          else setOpening({ status: opened.refusal === "session" ? "signed-out" : "unavailable" })
          return
        }
        await readDictionaries(opened.deck)
        if (following.aborted) return
        void opened.deck.follow(following).then((followed) => {
          if (stop.signal.aborted) return
          if (followed === "gone") setOpening({ status: "missing" })
          if (followed === "newer") setOpening({ status: "ready", deck: opened.deck, outdated: true })
        })
        setOpening({ status: "ready", deck: opened.deck, outdated: false })
      },
      () => {
        if (!following.aborted) setOpening({ status: "unavailable" })
      },
    )
    return () => stop.abort()
  }, [id, remote, open, closed, newer])
  return opening
}
