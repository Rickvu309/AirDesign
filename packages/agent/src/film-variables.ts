import * as doom from "@airdesign/doom"
import { filmFaces, filmMusic } from "@airdesign/taste"

import { isBlank, isFlat } from "./film-flat.js"
import { freeName } from "./film-names.js"
import { shotIn } from "./film-problems.js"
import { songAsked, songIn } from "./film-song.js"
import { type Fields, listed, only, tempoOf, wideOf, wrongIn } from "./film-photos.js"
import { defineOperation, type OperationContext } from "./operation.js"

const first = { key: 0, music: "juice", bed: "calm", level: 0.8 } as const

export function emptyIn(view: doom.Doom) {
  const [first, ...others] = doom.slidesOf(view)
  return first !== undefined && others.length === 0 && isBlank(view, first.id) ? first.id : undefined
}

export function soundOf(view: doom.Doom) {
  const wide = wideOf(view)
  const shots = doom.slidesOf(view).filter((slide) => doom.propOf(slide, "skipped") !== true)
  const layered = shots.length > 0 && shots.every(({ id }) => isFlat(view, id))
  const song = songIn(view)
  const music = wide?.music ?? (layered ? first.bed : first.music)
  return {
    tempo: tempoOf(view),
    key: wide?.key ?? first.key,
    ...(song === undefined || music === "none" ? { music } : {}),
    ...(song === undefined ? {} : { song }),
    ...(wide?.face === undefined ? {} : { face: wide.face }),
    level: { music: wide?.["level.music"] ?? first.level, moves: wide?.["level.moves"] ?? first.level },
  }
}

const keepsSize =
  'A film that is finished keeps its size. Lay the shots out again beside the ones it has: upright with format({ to: "9:16" }), square with "1:1", wide with "16:9". Read film-formats.'

const alongNote = (count: number) =>
  `The film has its new shape, and what it already held came along: ${count === 1 ? "1 shot" : `${String(count)} shots`}, as large as fits, in the middle. Lay each out for this shape: larger, over the whole height or width. The layers keep their ids.`

function isMadeHere(at: OperationContext, shot: doom.NodeId): boolean {
  const holdsNothingYet = !isFlat(at.view, shot) && shotIn(at.view, shot) === undefined
  if (holdsNothingYet || at.madeHere(shot, "type")) return true
  const layers = doom.descendantsOf(at.view, shot)
  return at.madeHere(shot, "timing") && layers.every(({ id }) => at.madeHere(id, "type"))
}

function sizeAsked(at: OperationContext, size: unknown) {
  const { w, h } = ((typeof size === "object" ? size : undefined) ?? {}) as Fields
  const sizes = Object.values(doom.shapeSizes)
  const asked = sizes.find((each) => each.w === w && each.h === h)
  if (asked === undefined)
    return wrongIn(at)("size", `Give one of ${sizes.map((each) => `{ w: ${each.w}, h: ${each.h} }`).join(", ")}.`)
  const now = doom.deckOf(at.view).size
  if (now.w === asked.w && now.h === asked.h) return undefined
  if (emptyIn(at.view) !== undefined) return { size: asked }
  const into = doom.shapeOf(asked)
  const laid = doom.shapesIn(at.view).some((shape) => shape !== into)
  if (laid || !doom.slidesOf(at.view).every(({ id }) => isMadeHere(at, id))) return wrongIn(at)("size", keepsSize)
  return { size: asked, into }
}

export const variables = defineOperation({
  name: "variables",
  fields: ["name", "size", "tempo", "key", "music", "song", "level", "face"],
  writes: true,
  open: {},
  example: 'variables({ tempo: 124, music: "midnight" })',
  run: async (at, fields) => {
    only(at, fields, ["name", "size", "tempo", "key", "music", "song", "level", "face"], "A film")
    const { name, size, tempo, key, music, song, level, face } = fields
    const wrong = wrongIn(at)
    if (music !== undefined && !filmMusic.some((track) => track === music))
      wrong("music", `Give one of ${listed(filmMusic)}.`)
    if (face != null && !filmFaces.some((each) => each === face)) wrong("face", `Give one of ${listed(filmFaces)}.`)
    if (level !== undefined && (typeof level !== "object" || level === null))
      wrong("level", "Give { music, moves }, each from 0 to 1.")
    const { music: loud, moves, ...other } = (level ?? {}) as Fields
    only(at, other, [], "level")
    const sung = await songAsked(at, song, music)
    const asSize = size === undefined ? undefined : sizeAsked(at, size)
    const fresh = asSize?.into === undefined ? asSize?.size : undefined
    if (name !== undefined || fresh !== undefined)
      await at.edit({
        op: "variables",
        ...(name === undefined ? {} : { name: await freeName(at, name, asSize?.size) }),
        ...(fresh === undefined ? {} : { size: fresh }),
      })
    if (asSize?.into !== undefined) {
      const count = doom.slidesOf(at.view).length
      await at.step({ op: "film", into: asSize.into })
      at.noted(() => [alongNote(count)])
    }
    const given = { bpm: tempo, key, music, face, "level.music": loud, "level.moves": moves }
    const wanted = Object.entries(given).filter(([, value]) => value !== undefined)
    const asked = [...Object.entries(sung.entries), ...wanted]
    if (asked.length > 0) await at.step({ op: "film", entries: Object.fromEntries(asked) })
    const { w, h } = doom.deckOf(at.view).size
    return {
      name: doom.deckName(at.view),
      size: { w, h },
      ...soundOf(at.view),
      ...(sung.send === undefined ? {} : { send: sung.send }),
    }
  },
})
