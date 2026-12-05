import type { DeckId } from "@airdesign/catalog"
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

export async function pictureSizes(
  host: DeckHost,
  deck: DeckId,
  fold: doom.Doom,
  slides: readonly doom.NodeId[],
): Promise<ReadonlyMap<string, Natural>> {
  const assets = imageAssets(fold, slides)
  if (assets.length === 0 || host.images === undefined) return new Map()
  const found = await host.images(deck, assets)
  return new Map(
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
}
