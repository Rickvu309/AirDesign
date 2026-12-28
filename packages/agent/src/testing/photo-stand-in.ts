import { type PhotoRecipe, storedPicture, type StoredPicture } from "@airdesign/catalog"

import type { PhotoEditor } from "../deck-host.js"
import { recorded } from "./recorded.js"
import { splitScreen } from "./split-screen.js"

export type PhotoStandIn = PhotoEditor & {
  readonly shades: Parameters<PhotoEditor["shadow"]>[2][]
  readonly places: Parameters<PhotoEditor["place"]>[2][]
  readonly splits: Parameters<PhotoEditor["split"]>[2][]
  readonly recordings: Parameters<PhotoEditor["recording"]>[1][]
}

export function photoStandIn(): PhotoStandIn {
  const made = new Map<string, { readonly original: StoredPicture; readonly recipe: PhotoRecipe }>()
  const shades: Parameters<PhotoEditor["shadow"]>[2][] = []
  const places: Parameters<PhotoEditor["place"]>[2][] = []
  const splits: Parameters<PhotoEditor["split"]>[2][] = []
  const recordings: Parameters<PhotoEditor["recording"]>[1][] = []
  const size = { width: 1200, height: 800 }
  return {
    shades,
    places,
    splits,
    recordings,
    recipes: async (_deck, assets) =>
      new Map(assets.flatMap((asset) => (made.has(asset) ? [[asset, made.get(asset)!.recipe] as const] : []))),
    bake: async (_deck, asset, recipe) => {
      const original = made.get(asset)?.original ?? asset
      if (Object.keys(recipe).length === 0)
        return { ok: true, asset: original, recipe, ...size, alpha: false, same: true }
      const baked = storedPicture((made.size + 160).toString(16).padStart(2, "0").repeat(32))
      made.set(baked, { original, recipe })
      return { ok: true, asset: baked, recipe, ...size, alpha: recipe.cutOut !== undefined, same: false }
    },
    shadow: async (_deck, _asset, shade) => {
      shades.push(shade)
      const asset = storedPicture((shades.length + 208).toString(16).padStart(2, "0").repeat(32))
      return { ok: true, asset, place: { x: 0.1, y: 0.5, w: 1.2, h: 0.6 } }
    },
    place: async (_deck, _asset, ask) => {
      places.push(ask)
      if (ask.size === "true") return { ok: true, works: false, why: "too-small", instead: "monument" }
      const views = ask.move === "still" ? 1 : 2
      return {
        ok: true,
        works: true,
        depth: storedPicture((places.length + 224).toString(16).padStart(2, "0").repeat(32)),
        props: {
          spot: "0 -1.5 -12",
          tall: 8,
          ...Object.fromEntries(Array.from({ length: views }, (_, at) => [`view${at + 1}`, `${at} 0 0 0 0 0 -10 28`])),
        },
      }
    },
    split: async (_deck, _asset, ask) => {
      splits.push(ask)
      return { ok: true, ...size, clear: false, layers: splitScreen }
    },
    recording: async (_deck, ask) => {
      recordings.push(ask)
      return ask.at === undefined
        ? recorded
        : { ok: true, seconds: recorded.seconds, pictures: ask.at.map(() => recorded.screens[0]!.picture!) }
    },
  }
}
