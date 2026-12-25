import { Color } from "three"
import type { Actor, Material, Scene, Shot } from "../film.js"
import { type Looks, looksIn } from "../keep/looks.js"
import { printedOf } from "../photo/print.js"
import { hasOwnPrint, solidOf } from "../photo/solid.js"
import type { Media, Sources } from "../photo/sources.js"
import type { Cast, CastFor } from "../stage/set.js"

const mostCasts = 16

type Making = { readonly coming: Promise<string | null>; cast?: Cast }
export type Detail = { readonly whole: boolean; readonly short: number; readonly passes: number }
type Still = (scene: Scene, shot: string, beat: number, detail: Detail) => Promise<ImageBitmap>
export type Ready = { readonly castFor: CastFor; readonly missing: readonly string[] }

type Kind = "print" | "photo" | "solid"

const kindOf = ({ form }: Actor, material: Material): Kind =>
  form === "print" || (form === "photo" && hasOwnPrint(material)) ? form : "solid"

export function castsOf(media: Media, still: Still) {
  const made = new Map<string, Making>()
  const looked = new WeakMap<Scene, Looks>()

  function looksFor(scene: Scene): Looks {
    const looks = looked.get(scene) ?? looksIn(scene)
    looked.set(scene, looks)
    return looks
  }

  async function make(key: string, material: Material, kind: Kind, sources: Sources): Promise<string | null> {
    try {
      const cast = await (kind === "print"
        ? printedOf(material, sources)
        : solidOf(material, sources, kind === "photo"))
      const entry = made.get(key)
      const wear = kind === "print" ? [] : material.colors.map((colour) => new Color(colour))
      if (entry === undefined) cast.free()
      else entry.cast = { ...cast, wear }
      return null
    } catch (error) {
      made.delete(key)
      return `${material.id}: ${String(error)}`
    }
  }

  function dropOldest(used: ReadonlySet<string>) {
    if ([...made.values()].some(({ cast }) => cast === undefined)) return
    for (const [key, { cast }] of made) {
      if (made.size <= mostCasts) return
      if (used.has(key)) continue
      made.delete(key)
      cast?.free()
    }
  }

  return async function ready(scene: Scene, { actors }: Shot, detail: Detail): Promise<Ready> {
    const looks = looksFor(scene)
    const sources: Sources = {
      image: async (id) => createImageBitmap(await media(id)),
      still: async (shot, beat) => still(scene, shot, beat, detail),
    }
    const keys = await Promise.all(
      actors.map(async (actor) => {
        const material = scene.material.find(({ id }) => id === actor.cast)
        const look = await looks.material(actor.cast)
        if (material === undefined || look === null) return null
        const kind = kindOf(actor, material)
        const seen = "shot" in material.from ? [detail.short, detail.passes, scene.shape, scene.bpm, scene.fps] : []
        const key = [kind, look, ...seen].join("|")
        const making = made.get(key) ?? { coming: make(key, material, kind, sources) }
        made.delete(key)
        made.set(key, making)
        return { key, making }
      }),
    )
    const missing = await Promise.all(keys.map(async (each) => each?.making.coming))
    dropOldest(new Set(keys.map((each) => each?.key ?? "")))
    return {
      castFor: (actor) => keys[actors.indexOf(actor)]?.making.cast,
      missing: [...new Set(missing.filter((reason) => typeof reason === "string"))],
    }
  }
}
