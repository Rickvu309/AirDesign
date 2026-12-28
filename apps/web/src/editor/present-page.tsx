import { formatHeaders, presentFoldPath, presentMediaPath, presentRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { useEffect, useMemo, useState } from "react"
import { presentCopy } from "@/copy/present-copy"
import { productCopy } from "@/copy/product-copy"
import { useNextPictures } from "@/editing/next-pictures"
import { reloadOnce } from "@/lib/newer-build"
import type { LiveView } from "@/lib/doom-slice"
import { DeckPresentLayer, useDeckPresent } from "./viewer/index"

export type PresentedDeck = { readonly name: string; readonly view: doom.Doom }

export async function readPresented(token: string): Promise<PresentedDeck | "newer" | "large" | undefined> {
  try {
    const response = await fetch(presentFoldPath(token), { headers: { accept: "application/json", ...formatHeaders } })
    const answer = presentRoutes.fold.result(await response.json())
    if (!answer.ok && answer.refusal === "newer") return "newer"
    if (!answer.ok && answer.refusal === "large") return "large"
    return answer.ok ? { name: answer.name, view: answer.fold } : undefined
  } catch {
    return undefined
  }
}

const hashed = /^[0-9a-f]{64}$/

function PresentMissing({ text }: { readonly text: string }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-stage px-4 text-center" data-present-page="missing">
      <p className="text-[length:var(--type-body)] text-[var(--white-80)]">{text}</p>
    </main>
  )
}

function noLanding() {}

export function PresentShowing({ token, deck }: { readonly token: string; readonly deck: PresentedDeck }) {
  const { view, name } = deck
  const client = useMemo<LiveView>(() => ({ view: () => view, subscribe: () => () => undefined }), [view])
  const slides = doom.slidesOf(view).map((slide) => slide.id)
  const present = useDeckPresent(client, slides, 0, noLanding, true)
  const served = (card: boolean) => (asset: string) =>
    hashed.test(asset) ? presentMediaPath(token, asset, card) : undefined
  const assetUrl = useNextPictures(view, slides, present.show?.at ?? 0, served(false), served(true))
  const { start } = present
  useEffect(() => start(0), [start])
  if (slides.length === 0) return <PresentMissing text={presentCopy.empty} />
  return (
    <main className="min-h-dvh bg-stage" data-present-page="show">
      <DeckPresentLayer
        present={present}
        title={name}
        client={client}
        slides={slides}
        size={doom.deckOf(view).size}
        assetUrl={assetUrl}
      />
    </main>
  )
}

export function PresentPage({ token }: { readonly token: string }) {
  const [deck, setDeck] = useState<PresentedDeck | "loading" | "missing" | "newer" | "large">("loading")
  useEffect(() => {
    let live = true
    void readPresented(token).then((found) => {
      if (live && !(found === "newer" && reloadOnce())) setDeck(found ?? "missing")
    })
    return () => {
      live = false
    }
  }, [token])
  useEffect(() => {
    if (typeof deck === "object") document.title = deck.name
  }, [deck])
  if (deck === "missing") return <PresentMissing text={presentCopy.missing} />
  if (deck === "newer") return <PresentMissing text={productCopy.newerVersionPage} />
  if (deck === "large")
    return <PresentMissing text={presentCopy.tooLarge(Math.round(doom.limits.deckBytes / 1_000_000))} />
  if (deck === "loading") return <main className="min-h-dvh bg-stage" data-present-page="loading" />
  return <PresentShowing token={token} deck={deck} />
}
