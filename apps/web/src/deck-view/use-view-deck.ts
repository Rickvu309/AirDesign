import type { DoomRemote, DoomView, openDoomView } from "@airdesign/live"
import { useEffect, useState } from "react"

export type ViewOpening<Deck extends DoomView = DoomView> =
  | { readonly status: "loading" }
  | { readonly status: "missing" | "unavailable" | "signed-out" }
  | { readonly status: "ready"; readonly deck: Deck }

type Refused = Exclude<Awaited<ReturnType<typeof openDoomView>>, { readonly ok: true }>

export type OpenDeck<Deck extends DoomView> = (
  remote: DoomRemote,
  id: string,
) => Promise<Refused | { readonly ok: true; readonly deck: Deck }>

export function useViewDeck<Deck extends DoomView>(
  id: string,
  remote: DoomRemote,
  open: OpenDeck<Deck>,
  { closed, recover = false }: { readonly closed?: AbortSignal | undefined; readonly recover?: boolean } = {},
): ViewOpening<Deck> {
  const [opening, setOpening] = useState<ViewOpening<Deck>>({ status: "loading" })
  useEffect(() => {
    const stop = new AbortController()
    const following = closed === undefined ? stop.signal : AbortSignal.any([stop.signal, closed])
    void open(remote, id).then(
      (opened) => {
        if (following.aborted) return
        if (!opened.ok) {
          if (!recover || opened.refusal === "deck" || opened.refusal === "owner") setOpening({ status: "missing" })
          else setOpening({ status: opened.refusal === "session" ? "signed-out" : "unavailable" })
          return
        }
        void opened.deck.follow(following).then((followed) => {
          if (!stop.signal.aborted && followed === "gone") setOpening({ status: "missing" })
        })
        setOpening({ status: "ready", deck: opened.deck })
      },
      (error: unknown) => {
        if (following.aborted) return
        if (!recover) throw error
        setOpening({ status: "unavailable" })
      },
    )
    return () => stop.abort()
  }, [id, remote, open, closed, recover])
  return opening
}
