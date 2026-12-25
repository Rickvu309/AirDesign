import { type PhotoRecipe, storedPicture, type StoredPicture } from "@airdesign/catalog"

import type { PhotoEditor } from "../deck-host.js"

export type PhotoStandIn = PhotoEditor & { readonly shades: Parameters<PhotoEditor["shadow"]>[2][] }

export function photoStandIn(): PhotoStandIn {
  const made = new Map<string, { readonly original: StoredPicture; readonly recipe: PhotoRecipe }>()
  const shades: Parameters<PhotoEditor["shadow"]>[2][] = []
  const size = { width: 1200, height: 800 }
  return {
    shades,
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
  }
}
