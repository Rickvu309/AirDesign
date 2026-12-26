import { Color } from "three"
import { type Actor, beatsIn, type Material, type Scene, type Shot } from "../film.js"
import { leapOf } from "../leap/leap.js"
import { avalancheOf } from "../avalanche/avalanche.js"
import { type Looks, looksIn } from "../keep/looks.js"
import { clipOf, moves } from "../photo/clip.js"
import { printedOf } from "../photo/print.js"
import { hasOwnPrint, type Solid, solidOf } from "../photo/solid.js"
import type { Media, Sources } from "../photo/sources.js"
import { worldOf } from "../photo/world.js"
import { radians } from "../pose/numbers.js"
import { roundOf } from "../round/round.js"
import type { Cast, CastFor } from "../stage/set.js"

const mostCasts = 16
const idleReading = 3
const steady = { short: 360, passes: 8 }

type Making = { readonly coming: Promise<string | null>; cast?: Cast }
export type Detail = { readonly whole: boolean; readonly short: number; readonly passes: number }
type Still = (scene: Scene, shot: string, beat: number, detail: Detail) => Promise<ImageBitmap>
export type Ready = {
  readonly castFor: CastFor
  readonly play: (frame: number) => Promise<void>
  readonly missing: readonly string[]
}

type Want = { readonly kind: Kind; readonly plays: boolean; readonly lean?: number }
type Kind = "print" | "photo" | "world" | "solid" | "leap" | "round" | "avalanche"

const leaps = ({ set, actors: [lead] }: Shot, material: readonly Material[]): boolean =>
  set?.name === "leap" && material.find(({ id }) => id === lead.cast)?.made?.cut !== undefined

const formOf = ({ form, clone }: Actor, material: Material): Kind =>
  form === "world"
    ? clone.how === "one"
      ? "world"
      : "print"
    : form === "print" || (form === "photo" && hasOwnPrint(material))
      ? form
      : "solid"

type Maker = (material: Material, sources: Sources, want: Want) => Promise<Solid>
const makers: Readonly<Record<Kind, Maker>> = {
  print: printedOf,
  world: worldOf,
  photo: async (material, sources) => solidOf(material, sources, true),
  solid: async (material, sources) => solidOf(material, sources, false),
  round: roundOf,
  avalanche: avalancheOf,
  leap: async (material, sources, { lean }) => leapOf(material, sources, lean),
}

const weightOf = ({ cast }: Making): number => (cast?.world ? 5 : cast?.act ? 3 : 1)

export function castsOf(media: Media, still: Still, dropped: (cast: Cast) => void) {
  const made = new Map<string, Making>()
  const files = new Map<string, Blob>()
  const moving = new Map<string, Promise<boolean>>()
  const looked = new WeakMap<Scene, Looks>()

  function looksFor(scene: Scene): Looks {
    const looks = looked.get(scene) ?? looksIn(scene)
    looked.set(scene, looks)
    return looks
  }

  async function fetched(id: string): Promise<Blob> {
    const file = files.get(id)
    files.delete(id)
    return file ?? media(id)
  }

  async function movesIn(id: string): Promise<boolean> {
    const looked =
      moving.get(id) ??
      (async () => {
        const file = await media(id)
        files.set(id, file)
        return moves(file)
      })().catch(() => {
        moving.delete(id)
        return false
      })
    moving.set(id, looked)
    return looked
  }

  async function cast(material: Material, want: Want, sources: Sources): Promise<Cast> {
    const { kind, plays } = want
    const { from, frames } = material
    const clip = "media" in from && plays ? await clipOf(await fetched(from.media), frames) : null
    const image: Sources["image"] =
      clip === null || !("media" in from)
        ? sources.image
        : async (id) => (id === from.media ? clip.still() : sources.image(id))
    const wear = kind === "print" || kind === "world" ? [] : material.colors.map((colour) => new Color(colour))
    try {
      const solid = await makers[kind](material, { ...sources, image }, want)
      const { screen, free } = solid
      if (screen === null) clip?.rest()
      return {
        ...solid,
        wear,
        play: async (seconds) => (screen === null ? undefined : clip?.play(screen, seconds)),
        rest: () => clip?.rest(),
        free() {
          clip?.close()
          free()
        },
      }
    } catch (error) {
      clip?.close()
      throw error
    }
  }

  async function make(key: string, material: Material, want: Want, sources: Sources): Promise<string | null> {
    try {
      const done = await cast(material, want, sources)
      const entry = made.get(key)
      if (entry === undefined) done.free()
      else entry.cast = done
      return null
    } catch (error) {
      made.delete(key)
      return `${material.id}: ${String(error)}`
    }
  }

  function dropOldest(used: ReadonlySet<string>) {
    if ([...made.values()].some(({ cast }) => cast === undefined)) return
    let held = [...made.values()].reduce((sum, making) => sum + weightOf(making), 0)
    for (const [key, making] of made) {
      const { cast } = making
      if (held <= mostCasts) return
      if (used.has(key)) continue
      made.delete(key)
      held -= weightOf(making)
      if (cast === undefined) continue
      dropped(cast)
      cast.free()
    }
  }

  return async function ready(scene: Scene, shot: Shot, detail: Detail): Promise<Ready> {
    const { actors } = shot
    const looks = looksFor(scene)
    const sources: Sources = {
      async image(id) {
        const file = await fetched(id)
        return createImageBitmap(file)
      },
      still: async (shot, beat) => still(scene, shot, beat, detail),
      steady: async (shot, beat) => still(scene, shot, beat, { ...detail, ...steady }),
    }
    const leaping = leaps(shot, scene.material)
    const alone = leaping ? "leap" : shot.set?.name === "avalanche" ? "avalanche" : null
    const keys = await Promise.all(
      actors.map(async (actor, slot) => {
        if (alone !== null && slot > 0) return null
        const material = scene.material.find(({ id }) => id === actor.cast)
        const look = await looks.material(actor.cast)
        if (material === undefined || look === null) return null
        const kind = alone ?? (shot.set?.name === "round" ? "round" : formOf(actor, material))
        const seen = "shot" in material.from ? [detail.short, detail.passes, scene.shape, scene.bpm, scene.fps] : []
        const plays = "media" in material.from && (await movesIn(material.from.media))
        const { lean } = shot.set?.props ?? {}
        const leans = kind === "leap" && typeof lean === "number" ? lean * radians : undefined
        const own = kind === "leap" ? [leans] : []
        const key = [kind, look, ...seen, ...own, ...(plays ? [actor.at] : [])].join("|")
        const want = { kind, plays, ...(leans === undefined ? {} : { lean: leans }) }
        const making = made.get(key) ?? { coming: make(key, material, want, sources) }
        made.delete(key)
        made.set(key, making)
        return { key, making }
      }),
    )
    const missing = await Promise.all(keys.map(async (each) => each?.making.coming))
    const used = new Set(keys.map((each) => each?.key ?? ""))
    const idle = [...made].filter(([key]) => !used.has(key))
    for (const [, { cast }] of idle.slice(0, -idleReading)) cast?.rest()
    dropOldest(used)
    return {
      castFor: (actor) => keys[actors.indexOf(actor)]?.making.cast,
      async play(frame) {
        const beat = Math.min(beatsIn(scene, frame), shot.beats, shot.freeze ?? Infinity)
        for (const [slot, { at }] of actors.entries())
          await keys[slot]?.making.cast?.play(((beat - at) * 60) / scene.bpm)
      },
      missing: [...new Set(missing.filter((reason) => typeof reason === "string"))],
    }
  }
}
