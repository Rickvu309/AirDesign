import { type DeckId, readStoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { DeckHost } from "./deck-host.js"

type Natural = { readonly width: number; readonly height: number; readonly vector?: boolean }

export function imageAssets(fold: doom.Doom, slides: readonly doom.NodeId[]): readonly string[] {
  const assets = slides.flatMap((slide) =>
    doom
      .descendantsOf(fold, slide)
      .flatMap((node) => doom.propOf(node, "fills") ?? [])
      .flatMap((paint) => (paint.kind === "image" ? [paint.asset] : [])),
  )
  return [...new Set(assets)]
}

export type Pictures = {
  readonly sizes: ReadonlyMap<string, Natural>
  readonly unread: ReadonlySet<string>
  readonly unchecked: boolean
}

export async function pictureSizes(
  host: DeckHost,
  deck: DeckId,
  fold: doom.Doom,
  slides: readonly doom.NodeId[],
): Promise<Pictures> {
  const all = imageAssets(fold, slides)
  const assets = all.filter((asset) => readStoredPicture(asset) !== undefined)
  const embedded = new Map<string, Natural>()
  for (const asset of all) {
    const bytes = doom.embeddedPng(asset)
    const size = bytes && doom.mediaSize(bytes)
    if (size) embedded.set(asset, size)
  }
  const unstored = all.filter((asset) => !embedded.has(asset) && readStoredPicture(asset) === undefined)
  if (assets.length === 0 || host.images === undefined)
    return { sizes: embedded, unread: new Set(unstored), unchecked: assets.length > 0 }
  const found = await host.images(deck, assets)
  const sizes = new Map(
    [...found.values()].flatMap((image) =>
      image.ok && image.width !== undefined && image.height !== undefined
        ? [
            [
              image.asset,
              { width: image.width, height: image.height, ...(image.vector ? { vector: true } : {}) },
            ] as const,
          ]
        : [],
    ),
  )
  const gone = (asset: string) => {
    const image = found.get(asset)
    return image !== undefined && !image.ok && image.refusal === "absent"
  }
  const unread = new Set([...unstored, ...assets.filter(gone)])
  const unchecked = assets.some((asset) => found.get(asset)?.ok !== true && !gone(asset))
  return { sizes: new Map([...sizes, ...embedded]), unread, unchecked }
}
