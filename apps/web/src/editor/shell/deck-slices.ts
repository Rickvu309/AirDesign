import type * as doom from "@airdesign/doom"
import { deckLocale, useDoomMeasure } from "@airdesign/render"
import { assetsIn, assetsShown, useAssetUrls } from "@/editing/use-asset-urls"
import { meshesIn, useStoredMeshes } from "@/editing/stored-meshes"
import { sameIds, useDoomSlice, type LiveView } from "@/lib/doom-slice"

const wholeView = (view: doom.Doom) => view
const sameLocale = (held: doom.Doom, next: doom.Doom) => deckLocale(held) === deckLocale(next)

export function useDeckMeasure(client: LiveView): doom.Measure {
  return useDoomMeasure(useDoomSlice(client, wholeView, sameLocale))
}

type WithAssets = { readonly view: doom.Doom; readonly assets: readonly string[] }

const withAssets = (view: doom.Doom): WithAssets => ({ view, assets: [...assetsIn(view), ...assetsShown(view)] })
const sameAssets = (held: WithAssets, next: WithAssets) => sameIds(held.assets, next.assets)

export function useDeckAssetUrls(deck: string, client: LiveView, onScreen: doom.NodeId | undefined) {
  return useAssetUrls(deck, useDoomSlice(client, withAssets, sameAssets).view, undefined, onScreen)
}

export function useDeckStoredMeshes(deck: string, client: LiveView): void {
  useStoredMeshes(deck, useDoomSlice(client, meshesIn, sameIds))
}
