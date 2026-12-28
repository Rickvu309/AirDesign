import { screenParts, swapScreenshot } from "@airdesign/agent"
import { deckRoutes } from "@airdesign/catalog"

import { mayEdit } from "../doom/deck-access.js"
import { openDoom } from "../doom/doom-deck.js"
import { storedPixelSize } from "../doom/media.js"
import { opened, refusal } from "../doom/opened-deck.js"
import type { JsonHttp, PostRoute } from "../platform/json-route.js"
import type { PhotoBench, PhotoRefused, PhotoVisit } from "./photo-bench.js"

type At<Visit> = (
  visit: Visit,
  email: string,
) => { readonly bench: PhotoBench; readonly photo: PhotoVisit; readonly once: string }

const splitWait = 40_000
const partsWait = 20_000

const onWire = { split: "service", spent: "busy" } as const
const wired = (kind: PhotoRefused["refusal"]) => ({
  ok: false as const,
  refusal: kind in onWire ? onWire[kind as keyof typeof onWire] : kind,
})

export function photoSwapRoute<Visit>({ jsonRoute }: JsonHttp<Visit>, at: At<Visit>): PostRoute<Visit> {
  return jsonRoute(deckRoutes.photoSwap, async (visit, { deck, sha256, node }, email) => {
    const { bench, photo, once } = at(visit, email)
    const stored = await openDoom(photo.db, { deck }, email)
    if (stored.ok && !mayEdit(stored.role)) return refusal("owner")
    const read = opened(deck, stored)
    if (!read.ok) return read
    if (!read.fold.nodes.has(node)) return { ok: false, refusal: "dead" }
    const swapped = await swapScreenshot({
      view: read.fold,
      target: node,
      asset: sha256,
      once,
      split: async (asset, ask) => {
        const split = await bench.split(photo, { deck, asset, ...ask }, splitWait, () => undefined)
        return split.ok ? split : { ...split, note: "" }
      },
      size: async (asset) => (await storedPixelSize(photo.db, deck, asset, photo.store)) ?? undefined,
    })
    if (swapped.ok) return swapped
    return swapped.refusal === "limit" ||
      swapped.refusal === "other" ||
      swapped.refusal === "unsplit" ||
      swapped.refusal === "blurry" ||
      swapped.refusal === "covered"
      ? { ok: false, refusal: swapped.refusal }
      : wired(swapped.refusal as PhotoRefused["refusal"])
  })
}

export function photoPartsRoute<Visit>({ jsonRoute }: JsonHttp<Visit>, at: At<Visit>): PostRoute<Visit> {
  return jsonRoute(deckRoutes.photoParts, async (visit, { deck, sha256 }, email) => {
    const { bench, photo } = at(visit, email)
    const found = await bench.found(photo, { deck, asset: sha256 }, partsWait)
    return found.ok ? { ok: true, ...screenParts(found) } : wired(found.refusal)
  })
}
