import { Color } from "three"
import { type Actor, beatsIn, heldAt, type Material, type Scene, type Shot, wordsIn } from "../film.js"
import { joined, type Letters, lettersIn, styleOf } from "../letters/letters.js"
import { leapOf } from "../leap/leap.js"
import { avalancheOf } from "../avalanche/avalanche.js"
import { type Place, placeOf } from "../place/place.js"
import { type Looks, looksIn } from "../keep/looks.js"
import { clipOf, moves } from "../photo/clip.js"
import { allRoundOf } from "../photo/all-round.js"
import { apart } from "../photo/loft.js"
import { printedOf } from "../photo/print.js"
import { hasOwnPrint, type Solid, solidOf } from "../photo/solid.js"
import type { Media, Sources } from "../photo/sources.js"
import { worldOf } from "../photo/world.js"
import { radians } from "../pose/numbers.js"
import { posterOf } from "../poster/poster.js"
import { posterWords, thrownIn } from "../poster/plan.js"
import { bubblesOf } from "../bubbles/bubbles.js"
import { roundOf } from "../round/round.js"
import { screenOf } from "../screen/screen.js"
import { trayOf } from "../tray/tray.js"
import { threadOf } from "../thread/thread.js"
import { sidesAround } from "../stage/around.js"
import { faceMark } from "./messages.js"
import type { Cast, CastFor } from "../stage/set.js"

const mostCasts = 16
const idleReading = 3
const steady = { short: 360, passes: 8 }

type Around = { readonly place: Place; readonly look: string }
const drawnAs = ({ from }: Material, { shape, bpm, fps }: Scene, { short, passes }: Detail) =>
  "shot" in from ? [short, passes, shape, bpm, fps] : []

async function placeIn({ actors, set }: Shot, scene: Scene, looks: Looks, detail: Detail): Promise<Around | null> {
  const photo = scene.material.find(({ id }) => id === actors[1]?.cast)
  const look = photo === undefined ? null : await looks.material(photo.id)
  if (photo === undefined || set === undefined || look === null) return null
  return { place: { photo, props: set.props }, look: JSON.stringify([look, drawnAs(photo, scene, detail), set.props]) }
}

type Making = { readonly coming: Promise<string | null>; cast?: Cast }
export type Detail = { readonly whole: boolean; readonly short: number; readonly passes: number }
type Still = (scene: Scene, shot: string, beat: number, detail: Detail) => Promise<ImageBitmap>
export type Ready = {
  readonly castFor: CastFor
  readonly play: (frame: number) => Promise<void>
  readonly letters: Letters | null
  readonly missing: readonly string[]
}

type View = NonNullable<Material["sides"]>[number]
type Other = { readonly cast: Cast; readonly turn: number }
type Made = { readonly cast: Cast; readonly lost: readonly string[] }
type Want = {
  readonly kind: Kind
  readonly plays: boolean
  readonly lean?: number
  readonly place?: Place
  readonly thrown?: readonly Material[]
  readonly thin?: boolean
  readonly shot?: Shot
  readonly next?: Material
}
type Whole = "avalanche" | "bubbles" | "poster" | "place" | "screen" | "thread" | "tray"
type Kind = "print" | "photo" | "world" | "solid" | "leap" | "round" | Whole

const filling: readonly string[] = [
  "avalanche",
  "bubbles",
  "poster",
  "place",
  "screen",
  "thread",
  "tray",
] satisfies readonly Whole[]
const fills = (name?: string): name is Whole => name !== undefined && filling.includes(name)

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
  photo: async (material, sources) => solidOf(material, sources, "leaves"),
  solid: async (material, sources) => solidOf(material, sources, "alone"),
  round: roundOf,
  avalanche: avalancheOf,
  bubbles: bubblesOf,
  tray: trayOf,
  place: async (material, sources, { place }) => {
    if (place === undefined) throw new Error("this shot has no photo of a place")
    return placeOf(material, sources, place)
  },
  thread: threadOf,
  screen: async (material, sources, { shot, next }) => screenOf(material, sources, { shot: shot!, next }),
  leap: async (material, sources, { lean }) => leapOf(material, sources, lean),
  poster: async (material, sources, { thrown = [], thin = false }) => posterOf(material, sources, { thrown, thin }),
}

const weightOf = ({ cast }: Making): number =>
  cast?.world ? 5 : cast?.act ? 3 : cast?.whole ? 2 : (cast?.sides?.length ?? 1)

export function castsOf(media: Media, still: Still, dropped: (cast: Cast) => void) {
  const made = new Map<string, Making>()
  const files = new Map<string, Blob>()
  const moving = new Map<string, Promise<boolean>>()
  const faces = new Map<string, Promise<Letters>>()
  const helped = new WeakMap<Letters, Letters>()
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

  async function letters(face?: string): Promise<Letters> {
    const style = styleOf(face)
    const found =
      faces.get(style.family) ??
      (async () => lettersIn(await (await media(`${faceMark}${style.family}`)).arrayBuffer(), style))().catch(
        (error: unknown) => {
          faces.delete(style.family)
          throw error
        },
      )
    faces.set(style.family, found)
    return found
  }

  async function lettersFor(words: string, face?: string): Promise<Letters> {
    const own = await letters(face)
    if (own.lacks(words) === "") return own
    const usual = await letters()
    const both = helped.get(own) ?? joined(own, usual)
    helped.set(own, both)
    const lost = both.lacks(words)
    if (lost !== "") throw new Error(`no letters for ${lost}`)
    return both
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

  async function firstOf(id: string): Promise<ImageBitmap> {
    const clip = await clipOf(await fetched(id), undefined)
    try {
      return await clip.still()
    } finally {
      clip.close()
    }
  }

  async function cast(material: Material, want: Want, sources: Sources): Promise<Cast> {
    const { kind, plays } = want
    const { from, frames } = material
    const clip = "media" in from && plays ? await clipOf(await fetched(from.media), frames) : null
    const image: Sources["image"] = async (id) => {
      if (clip !== null && "media" in from && id === from.media) return clip.still()
      return kind === "screen" && (await movesIn(id)) ? firstOf(id) : sources.image(id)
    }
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

  async function othersOf(material: Material, views: readonly View[], sources: Sources) {
    const others: Other[] = []
    const lost: string[] = []
    for (const { cut, turn } of views) {
      const { id, thick, colors } = material
      const alone = { id, from: { media: cut }, made: { cut }, thick, colors }
      try {
        others.push({ cast: await cast(alone, { kind: "solid", plays: false }, sources), turn })
      } catch (error) {
        lost.push(String(error))
      }
    }
    return { others, lost }
  }

  async function withSides(material: Material, front: Cast, sources: Sources): Promise<Made> {
    const seen = new Map<string, ImageBitmap>()
    const lost: string[] = []
    const views: View[] = []
    try {
      for (const view of material.sides ?? [])
        try {
          if (!seen.has(view.cut)) seen.set(view.cut, await sources.image(view.cut))
          views.push(view)
        } catch (error) {
          lost.push(String(error))
        }
      const image: Sources["image"] = async (id) => {
        const held = seen.get(id)
        return held === undefined ? sources.image(id) : createImageBitmap(held)
      }
      if (views.length === 0) return { cast: front, lost }
      const round = await allRoundOf({ ...material, sides: apart(views) }, { ...sources, image })
      if (round !== null) {
        const free = () => {
          front.free()
          round.free()
        }
        return { cast: { ...front, whole: { ...front, ...round }, free }, lost: [...lost, ...round.lost] }
      }
      const { others, lost: empty } = await othersOf(material, apart(views), { ...sources, image })
      const all = [...lost, ...empty]
      if (others.length === 0) return { cast: front, lost: all }
      const free = () => {
        for (const each of [front, ...others.map((other) => other.cast)]) each.free()
      }
      return { cast: { ...front, sides: sidesAround(front, others), free }, lost: all }
    } finally {
      for (const each of seen.values()) each.close()
    }
  }

  async function madeOf(material: Material, want: Want, sources: Sources): Promise<Made> {
    const front = await cast(material, want, sources)
    if (want.kind !== "solid" || want.plays || material.face !== undefined || material.sides === undefined)
      return { cast: front, lost: front.lost ?? [] }
    try {
      return await withSides(material, front, sources)
    } catch (error) {
      return { cast: front, lost: [String(error)] }
    }
  }

  async function make(key: string, material: Material, want: Want, sources: Sources): Promise<string | null> {
    try {
      const { cast: done, lost } = await madeOf(material, want, sources)
      const entry = made.get(key)
      if (entry === undefined) done.free()
      else entry.cast = done
      return lost.length === 0 ? null : `${material.id}: ${lost.join(", ")}`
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
      letters,
      still: async (shot, beat) => still(scene, shot, beat, detail),
      steady: async (shot, beat) => still(scene, shot, beat, { ...detail, ...steady }),
    }
    const leaping = leaps(shot, scene.material)
    const named = shot.set?.name
    const alone = leaping ? "leap" : fills(named) ? named : null
    const around = named === "place" ? await placeIn(shot, scene, looks, detail) : null
    const thrown =
      named === "poster" ? thrownIn(shot).flatMap(({ cast }) => scene.material.filter(({ id }) => id === cast)) : []
    const thin = shot.set?.props.thin === true
    const looksThrown = await Promise.all(thrown.map(async ({ id }) => looks.material(id)))
    const keys = await Promise.all(
      actors.map(async (actor, slot) => {
        if (alone !== null && slot > 0) return null
        const material = scene.material.find(({ id }) => id === actor.cast)
        const look = await looks.material(actor.cast)
        if (material === undefined || look === null) return null
        const kind = alone ?? (shot.set?.name === "round" ? "round" : formOf(actor, material))
        const plays = "media" in material.from && (await movesIn(material.from.media))
        const { lean } = shot.set?.props ?? {}
        const leans = kind === "leap" && typeof lean === "number" ? lean * radians : undefined
        const [, second] = actors
        const next = kind === "screen" ? scene.material.find(({ id }) => id === second?.cast) : undefined
        const paired = next === undefined ? null : await looks.material(next.id)
        const owns: Partial<Record<Kind, readonly unknown[]>> = {
          leap: [leans],
          poster: [thin, ...looksThrown],
          screen: [paired, JSON.stringify(shot.set?.props)],
        }
        const own = owns[kind] ?? (around === null ? [] : [around.look])
        const drawn = [material, ...(next === undefined ? [] : [next])].flatMap((each) => drawnAs(each, scene, detail))
        const key = [kind, look, ...drawn, ...own, ...(plays ? [actor.at] : [])].join("|")
        const want = {
          kind,
          plays,
          thrown,
          thin,
          ...(leans === undefined ? {} : { lean: leans }),
          ...(around === null ? {} : { place: around.place }),
          ...(kind === "screen" && { shot }),
          ...(next !== undefined && { next }),
        }
        const making = made.get(key) ?? { coming: make(key, material, want, sources) }
        made.delete(key)
        made.set(key, making)
        return { key, making }
      }),
    )
    const words = named === "poster" ? "" : wordsIn(shot)
    const spoken =
      words === "" ? null : await lettersFor(words, scene.face).catch((error: unknown) => `the words: ${String(error)}`)
    const signed = await Promise.all(
      (named === "poster" ? posterWords(shot) : []).map(async ([face, text]) =>
        lettersFor(text, face).catch((error: unknown) => `the words: ${String(error)}`),
      ),
    )
    const missing = await Promise.all(keys.map(async (each) => each?.making.coming))
    const used = new Set(keys.map((each) => each?.key ?? ""))
    const idle = [...made].filter(([key]) => !used.has(key))
    for (const [, { cast }] of idle.slice(0, -idleReading)) cast?.rest()
    dropOldest(used)
    return {
      castFor: (actor) => keys[actors.indexOf(actor)]?.making.cast,
      async play(frame) {
        const beat = heldAt(shot, Math.min(beatsIn(scene, frame), shot.beats))
        for (const [slot, { at }] of actors.entries())
          await keys[slot]?.making.cast?.play(((beat - at) * 60) / scene.bpm)
      },
      letters: typeof spoken === "string" ? null : spoken,
      missing: [...new Set([...missing, spoken, ...signed].filter((reason) => typeof reason === "string"))],
    }
  }
}
