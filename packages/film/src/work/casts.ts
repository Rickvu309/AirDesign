import { Color } from "three"
import type { Material } from "../film.js"
import { type Media, solidOf } from "../photo/solid.js"
import type { Cast } from "../stage/set.js"

const mostCasts = 16

type Making = { readonly coming: Promise<string | null>; cast?: Cast }

export function castsOf(media: Media) {
  const made = new Map<string, Making>()
  const keys = new WeakMap<Material, string>()

  function keyOf(material: Material): string {
    const key = keys.get(material) ?? JSON.stringify(material)
    keys.set(material, key)
    return key
  }

  async function make(key: string, material: Material): Promise<string | null> {
    try {
      const solid = await solidOf(material, media)
      const entry = made.get(key)
      if (entry === undefined) solid.free()
      else entry.cast = { ...solid, wear: material.colors.map((colour) => new Color(colour)) }
      return null
    } catch (error) {
      made.delete(key)
      return `${material.id}: ${String(error)}`
    }
  }

  function dropOldest(used: ReadonlySet<string>) {
    for (const [key, { cast }] of made) {
      if (made.size <= mostCasts) return
      if (used.has(key) || cast === undefined) continue
      made.delete(key)
      for (const mesh of cast.meshes) mesh.dispose()
      cast.free()
    }
  }

  return {
    of: (material: Material): Cast | undefined => made.get(keyOf(material))?.cast,
    async missing(materials: readonly Material[]): Promise<readonly string[]> {
      const used = new Set(materials.map(keyOf))
      const coming = materials.map((material) => {
        const key = keyOf(material)
        const making = made.get(key) ?? { coming: make(key, material) }
        made.delete(key)
        made.set(key, making)
        return making.coming
      })
      dropOldest(used)
      return (await Promise.all(coming)).filter((reason) => reason !== null)
    },
  }
}
