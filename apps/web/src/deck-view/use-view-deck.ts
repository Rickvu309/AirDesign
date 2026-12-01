import { memoryStorage, openDoomDeck, type DoomDeck, type DoomRemote } from "@airdesign/live"
import { useEffect, useState } from "react"

export type ViewOpening =
  | { readonly status: "loading" }
  | { readonly status: "missing" | "unavailable" | "signed-out" }
  | { readonly status: "ready"; readonly deck: DoomDeck }

export function useViewDeck(
  id: string,
  remote: DoomRemote,
  { closed, recover = false }: { readonly closed?: AbortSignal | undefined; readonly recover?: boolean } = {},
): ViewOpening {
  const [opening, setOpening] = useState<ViewOpening>({ status: "loading" })
  useEffect(() => {
    const stop = new AbortController()
    const following = closed === undefined ? stop.signal : AbortSignal.any([stop.signal, closed])
    void openDoomDeck(remote, id, { storage: memoryStorage() }).then(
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
  }, [id, remote, closed, recover])
  return opening
}
