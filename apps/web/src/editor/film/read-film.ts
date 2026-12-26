import * as doom from "@airdesign/doom"
import type { Actor, Film, Material, Shot } from "@airdesign/film"
import { sameIds } from "@/lib/doom-slice"

export type FilmCut = {
  readonly slide: doom.NodeId
  readonly frame: doom.NodeId
  readonly name: string
  readonly origin: doom.Props["origin"]
  readonly kept: doom.FilmShot
  readonly shot: Shot
}
export type FilmRead = {
  readonly wide: doom.Props["film"] | undefined
  readonly shape: Film["shape"]
  readonly cuts: readonly FilmCut[]
  readonly inner: readonly FilmCut[]
}

const firstTempo = 120
const firstRate = 30
const firstMusic = "juice"
const firstLevel = 0.8

type Kept = doom.FilmShot["actors"][number]

const actorOf = ({ z, ...rest }: Kept): Actor => ({ ...rest, ...(z === undefined ? {} : { z }) })

const nobody: Actor = {
  cast: "",
  form: "solid",
  clone: { n: 1, how: "one", gap: 1, word: "", dress: 0 },
  move: { how: "still", amount: 0, every: 1 },
  size: 1,
  turn: 0,
  tilt: 0,
  x: 0,
  y: 0,
  at: 0,
}

export function shotFrom(
  id: doom.NodeId,
  { beats, actors, camera, ground, floor, word, light, freeze, thaw, set }: doom.FilmShot,
): Shot {
  const [lead = nobody, ...others] = actors.map(actorOf)
  const extra = {
    ...(freeze === undefined ? {} : { freeze }),
    ...(thaw === undefined ? {} : { thaw }),
    ...(set === undefined ? {} : { set }),
  }
  return { id, beats, actors: [lead, ...others], camera, ground, floor, word, light, ...extra }
}

type KeptMaterial = ReturnType<typeof doom.materialsOf>[number]

const materialOf = ([id, { from, frames, made, face, sides, thick, core, colors }]: KeptMaterial): Material => ({
  id,
  from,
  thick,
  colors,
  ...(frames === undefined ? {} : { frames }),
  ...(made === undefined ? {} : { made }),
  ...(face === undefined ? {} : { face }),
  ...(sides === undefined ? {} : { sides }),
  ...(core === undefined ? {} : { core }),
})

const materialsRead = new WeakMap<object, readonly Material[]>()

function materialsIn(wide: FilmRead["wide"]): readonly Material[] {
  if (wide === undefined) return []
  const read = materialsRead.get(wide) ?? doom.materialsOf(wide).map(materialOf)
  materialsRead.set(wide, read)
  return read
}

const shapeOf = ({ w, h }: { readonly w: number; readonly h: number }): Film["shape"] =>
  w === h ? "1:1" : w > h ? "16:9" : "9:16"

const cutsRead = new WeakMap<doom.Node, FilmCut>()

function cutOf(view: doom.Doom, slide: doom.Node): FilmCut | null {
  const frame = doom.childrenOf(view, slide.id).find((node) => doom.shotOf(node) !== undefined)
  const kept = doom.shotOf(frame)
  const origin = doom.propOf(frame, "origin")
  if (frame === undefined || kept === undefined || origin === undefined) return null
  const name = doom.propOf(slide, "name") ?? ""
  const was = cutsRead.get(frame)
  if (was?.slide === slide.id && was.name === name) return was
  const cut = { slide: slide.id, frame: frame.id, name, origin, kept, shot: shotFrom(slide.id, kept) }
  cutsRead.set(frame, cut)
  return cut
}

export function readFilm(view: doom.Doom): FilmRead {
  const cutsOf = (skipped: boolean) =>
    doom
      .slidesOf(view)
      .filter((slide) => (doom.propOf(slide, "skipped") === true) === skipped)
      .map((slide) => cutOf(view, slide))
      .filter((cut) => cut !== null)
  return {
    wide: doom.propOf(doom.deckNode(view), "film"),
    shape: shapeOf(doom.deckOf(view).size),
    cuts: cutsOf(false),
    inner: cutsOf(true),
  }
}

export const sameFilm = (held: FilmRead, next: FilmRead): boolean =>
  held.wide === next.wide &&
  held.shape === next.shape &&
  sameIds(held.cuts, next.cuts) &&
  sameIds(held.inner, next.inner)

export function filmOf({ wide, shape, cuts, inner }: FilmRead): Film | null {
  const [first, ...rest] = cuts.map(({ shot }) => shot)
  if (first === undefined) return null
  return {
    shape,
    bpm: wide?.bpm ?? firstTempo,
    fps: wide?.fps ?? firstRate,
    shots: [first, ...rest, ...inner.map(({ shot }) => ({ ...shot, skipped: true }))],
    material: materialsIn(wide),
    ...(wide?.face === undefined ? {} : { face: wide.face }),
    score: {
      key: wide?.key ?? 0,
      music: wide?.music ?? firstMusic,
      level: { music: wide?.["level.music"] ?? firstLevel, moves: wide?.["level.moves"] ?? firstLevel },
      sounds: Object.fromEntries(cuts.map(({ slide, kept }) => [slide, kept.sound])),
    },
  }
}
