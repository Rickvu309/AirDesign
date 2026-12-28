import { removeLayers } from "./film-gone.js"
import { screenshotWidths } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { filmFaces, filmMusic, startRules } from "@airdesign/taste"

import {
  type Fields,
  insertPhoto,
  lookAt,
  listed,
  only,
  photosIn,
  thickness,
  updatePhoto,
  tempoOf,
  wideOf,
  wrongIn,
} from "./film-photos.js"
import { formatOf } from "./film-formats.js"
import { placedShot, placesOf } from "./film-place.js"
import {
  asksFlat,
  insertFlat,
  insertLayer,
  isBlank,
  isFlat,
  openBlank,
  layerVerbs,
  movesLayers,
  onLayers,
  readFlat,
  shotBefore,
  updateFlat,
  updateLayer,
} from "./film-flat.js"
import { handleOf } from "./film-marks.js"
import { forgetMove } from "./film-moves.js"
import { filmProblems, shotIn, timingOf } from "./film-problems.js"
import { heard } from "./film-said.js"
import { type Photos, photoOf, shotFields, shotFrom, toldShot } from "./film-shot-fields.js"
import { freeName } from "./film-names.js"
import { defineOperation, type Operation, type OperationContext, roots, targeted } from "./operation.js"

const first = { key: 0, music: "juice", bed: "calm", level: 0.8 } as const

const entriesOf = (photos: Photos): Fields =>
  Object.fromEntries([...photos].map(([id, photo]) => [`material.${id}`, photo]))

const said = (at: OperationContext, field: string, value: unknown): string | undefined =>
  value === undefined || typeof value === "string" ? value : wrongIn(at)(field, `Give ${field} as words.`)

const castsOf = (shot: doom.FilmShot | undefined) =>
  shot === undefined ? [] : [shot, ...(shot.takes ?? [])].flatMap(({ actors }) => actors.map(({ cast }) => cast))

function paintsLeft(view: doom.Doom, target: doom.NodeId | undefined, next: doom.FilmShot | undefined): Fields {
  if (target === undefined || next === undefined) return {}
  const photos = photosIn(view)
  const used = new Set([
    ...castsOf(next),
    ...doom.slidesOf(view).flatMap(({ id }) => (id === target ? [] : castsOf(shotIn(view, id)))),
  ])
  const gone = castsOf(shotIn(view, target)).filter((cast) => photoOf(photos, cast).photo !== cast && !used.has(cast))
  return Object.fromEntries(gone.map((id) => [`material.${id}`, null]))
}

function emptyIn(view: doom.Doom) {
  const [first, ...others] = doom.slidesOf(view)
  return first !== undefined && others.length === 0 && isBlank(view, first.id) ? first.id : undefined
}

export const leftEmpty = (began: doom.Doom, id: unknown): string | undefined =>
  doom.deckProduct(began) === "motion" && emptyIn(began) === id
    ? `${String(id)} was the empty shot this film began with. It left when your first shot came. Use the id that insert gave.`
    : undefined

function besideEmpty(at: OperationContext, targets: readonly unknown[]): readonly unknown[] {
  const empty = emptyIn(at.began)
  if (empty === undefined || !targets.includes(empty)) return targets
  const isGone = !doom.slidesOf(at.view).some(({ id }) => id === empty)
  if (!isGone && emptyIn(at.view) !== empty) return targets
  at.noted(() => [
    isGone
      ? `${empty} was the empty shot this film began with. It left when your first shot came, so it needed no removing.`
      : `${empty} is an empty shot. It needs no removing: it leaves when your first shot comes.`,
  ])
  return targets.filter((id) => id !== empty)
}

const unnamed =
  (began: doom.Doom) =>
  (view: doom.Doom): readonly string[] =>
    doom.deckNameFollows(view, startRules) && doom.deckName(view) === doom.deckName(began)
      ? [`The film has no name of its own yet. Name it after the app and what is new, with variables({ name }).`]
      : []

async function writeShot(at: OperationContext, target: doom.NodeId | undefined, asked: Fields) {
  const { after, name, idea, ...look } = asked
  const place = after === undefined ? {} : { after: after === null ? null : at.node(after, "after").id }
  const labels = { name: said(at, "name", name), notes: said(at, "idea", idea) }
  const was = target === undefined ? undefined : shotIn(at.view, target)
  const drawn = Object.keys(look).length > 0 || was === undefined
  const photos = photosIn(at.view)
  const placed = await placedShot(at, look, was, photos)
  const known = new Map([...photos, ...placed.read])
  const made = drawn ? shotFrom(placed.look, was, known, wrongIn(at)) : undefined
  return at.step({
    op: "film",
    ...(made === undefined
      ? {}
      : {
          entries: { ...paintsLeft(at.view, target, made.shot), ...entriesOf(made.paints), ...entriesOf(placed.read) },
        }),
    shot: {
      ...place,
      ...(target === undefined ? {} : { target }),
      ...(labels.name === undefined ? {} : { name: labels.name }),
      ...(labels.notes === undefined ? {} : { notes: labels.notes }),
      ...(made === undefined ? {} : { props: made.shot }),
    },
  })
}

function labelsIn(view: doom.Doom, shot: doom.NodeId | undefined): Fields {
  const node = shot && view.nodes.get(shot)
  const [name, idea] = [doom.propOf(node, "name"), doom.propOf(node, "notes")?.chars]
  return { ...(name ? { name } : {}), ...(idea ? { idea } : {}) }
}

const addedShot = async (at: OperationContext, asked: Fields) =>
  (await writeShot(at, undefined, asked)).find((id) => at.view.nodes.get(id)?.type === "slide")

async function readAgain(at: OperationContext, photo: string) {
  for (const shot of placesOf(at.view, photo)) {
    const { height = null } = shotIn(at.view, shot)?.set?.props ?? {}
    await writeShot(at, shot, { set: { name: "place", props: { height } } })
  }
}

function shotNode(at: OperationContext, target: unknown): doom.NodeId {
  const node = at.node(target, "target")
  return doom.slideOf(at.view, node.id) ?? node.id
}

function inOrder(at: OperationContext, { before, ...asked }: Fields): Fields {
  if (before === undefined) return asked
  if (asked.after !== undefined) wrongIn(at)("before", "Give before or after, not both.")
  return { ...asked, after: shotBefore(at, before) }
}

const insert = defineOperation({
  name: "insert",
  fields: ["kind", "after", "image", "cutOut", "thick", "core", "colors", "sides", ...shotFields],
  writes: true,
  open: {},
  example: 'insert({ kind: "shot", photo, words: "KITE", camera: "push" })',
  run: async (at, fields) => {
    const { kind, ...told } = fields
    const given = kind === "shot" ? inOrder(at, told) : told
    if (kind === "photo") {
      const id = await insertPhoto(at, given)
      if (given.cutOut !== undefined || given.thick !== undefined) await readAgain(at, id)
      at.named(given.name, [id])
      return id
    }
    if (kind !== "shot") return insertLayer(at, fields)
    const empty = given.after === undefined ? emptyIn(at.view) : undefined
    const asked = { ...labelsIn(at.view, empty), ...given }
    at.noted(unnamed(at.began))
    if (!asksFlat(asked)) only(at, asked, ["after", ...shotFields], "A shot of a photo")
    const shot = await at.allOrNothing(async () => {
      const made = asksFlat(asked) ? await insertFlat(at, undefined, asked) : await addedShot(at, asked)
      if (empty !== undefined) await at.edit({ op: "remove", targets: [empty] })
      return made
    })
    at.named(asked.name, shot === undefined ? [] : [shot])
    return shot
  },
})

const update = defineOperation({
  name: "update",
  fields: ["target", "cutOut", "thick", "core", "colors", "sides", ...shotFields],
  writes: true,
  open: {},
  example: 'update({ target: shot, camera: "circle" })',
  run: async (at, { target, ...asked }) => {
    const photo = typeof target === "string" ? photosIn(at.view).get(target) : undefined
    if (photo !== undefined) {
      await updatePhoto(at, target as string, photo, asked)
      if (asked.cutOut !== undefined || asked.thick !== undefined) await readAgain(at, target as string)
      return undefined
    }
    const shot = shotNode(at, target)
    const { name: _name, idea: _idea, ...shown } = asked
    const asksLayers = isBlank(at.view, shot) && asksFlat(asked)
    if (asksLayers && Object.keys(shown).length > 0) await openBlank(at, shot)
    if (asksLayers || isFlat(at.view, shot)) {
      await (shot === target ? updateFlat(at, shot, asked) : updateLayer(at, { target, ...asked }))
      return undefined
    }
    only(at, asked, shotFields, "A shot")
    await writeShot(at, shot, asked)
    return undefined
  },
})

const remove: Operation = defineOperation({
  name: "remove",
  fields: ["target", "targets"],
  writes: true,
  open: {},
  example: "remove({ target: shot })",
  run: async (at, fields) => {
    const asked = targeted(fields).targets as readonly unknown[]
    const targets = besideEmpty(at, asked)
    if (targets.length === 0 && asked.length > 0) return
    const moves = targets.flatMap((each) => handleOf(each) ?? [])
    if (moves.length > 0) {
      const others = targets.filter((each) => handleOf(each) === undefined)
      await at.allOrNothing(async () => {
        for (const move of moves as Fields[]) if (!others.includes(move.layer)) await forgetMove(at, move)
        if (others.length > 0) await remove.run(at, { targets: others })
      })
      return
    }
    const photos = photosIn(at.view)
    const gone = targets.filter((id): id is string => typeof id === "string" && photos.has(id))
    if (gone.length === 0) {
      await removeLayers(at, targets)
      return
    }
    const lost = [...photos.keys()].filter((id) => gone.includes(photoOf(photos, id).photo))
    const used = doom
      .slidesOf(at.view)
      .filter(({ id }) => castsOf(shotIn(at.view, id)).some((cast) => lost.includes(cast)))
    if (used.length > 0)
      wrongIn(at)(
        "target",
        `Shots ${listed(used.map(({ id }) => id))} still show this photo. Change or remove them first.`,
      )
    await at.step({ op: "film", entries: Object.fromEntries(lost.map((id) => [`material.${id}`, null])) })
    const shots = targets.filter((id) => !gone.includes(id as string))
    if (shots.length > 0) await removeLayers(at, shots)
  },
})

function soundOf(view: doom.Doom) {
  const wide = wideOf(view)
  const shots = doom.slidesOf(view).filter((slide) => doom.propOf(slide, "skipped") !== true)
  const layered = shots.length > 0 && shots.every(({ id }) => isFlat(view, id))
  return {
    tempo: tempoOf(view),
    key: wide?.key ?? first.key,
    music: wide?.music ?? (layered ? first.bed : first.music),
    ...(wide?.face === undefined ? {} : { face: wide.face }),
    level: { music: wide?.["level.music"] ?? first.level, moves: wide?.["level.moves"] ?? first.level },
  }
}

const rounded = (value: number) => Math.round(value * 100) / 100

function shotsOf(view: doom.Doom) {
  const tempo = tempoOf(view)
  let beat = 0
  return doom.slidesOf(view).map((slide) => {
    const beats = shotIn(view, slide.id)?.beats ?? timingOf(view, slide.id)?.beats ?? 0
    const idea = doom.propOf(slide, "notes")?.chars
    const first = beat
    beat += doom.propOf(slide, "skipped") === true ? 0 : beats
    return {
      id: slide.id,
      name: doom.propOf(slide, "name") ?? "",
      ...(idea === undefined || idea === "" ? {} : { idea }),
      beats,
      first,
      starts: rounded((first * 60) / tempo),
      seconds: rounded((beats * 60) / tempo),
    }
  })
}

const toldPhotos = (photos: Photos) =>
  [...photos].flatMap(([id, { name, from, made, thick, core, colors, sides }]) =>
    photoOf(photos, id).photo !== id
      ? []
      : [
          {
            id,
            name,
            image: "media" in from ? from.media : from.shot,
            cutOut: made?.cut !== undefined || thick > thickness.whole,
            thick,
            ...(core === undefined ? {} : { core }),
            colors,
            ...(sides === undefined ? {} : { sides: sides.map(({ cut, turn }) => ({ image: cut, turn })) }),
          },
        ],
  )

const get = defineOperation({
  name: "get",
  fields: ["target", "limit"],
  open: {},
  example: "get().shots",
  run: async (at, { target, limit, ...rest }) => {
    only(at, rest, ["target", "limit"], "get")
    at.read()
    const { view } = at
    const photos = photosIn(view)
    if (typeof target === "string" && photos.has(target)) return toldPhotos(photos).find(({ id }) => id === target)
    const shots = shotsOf(view)
    if (target === undefined) {
      const { w, h } = doom.deckOf(view).size
      const formats = doom.shapesIn(view)
      return {
        name: doom.deckName(view),
        product: at.product,
        size: { w, h },
        ...(formats.length === 0 ? {} : { formats: formats.map(formatOf) }),
        ...soundOf(view),
        photos: toldPhotos(photos),
        shots,
        problems: filmProblems(
          view,
          shots.map(({ id }) => id),
        ),
      }
    }
    const slide = shotNode(at, target)
    const shot = shotIn(view, slide)
    if (isFlat(view, slide))
      return {
        ...(slide === target ? shots.find(({ id }) => id === slide) : {}),
        ...(await readFlat(at, target, limit)),
      }
    return {
      ...shots.find(({ id }) => id === slide),
      ...(shot === undefined ? {} : toldShot(shot, photos)),
      problems: filmProblems(view, [slide]),
    }
  },
})

const keepsSize =
  'Only a film without a shot changes its size. Lay the shots out again beside the ones it has: upright with format({ to: "9:16" }), square with "1:1", wide with "16:9". Read film-formats.'

function sizeAsked(at: OperationContext, size: unknown) {
  const { w, h } = ((typeof size === "object" ? size : undefined) ?? {}) as Fields
  const sizes = Object.values(doom.shapeSizes)
  const asked = sizes.find((each) => each.w === w && each.h === h)
  if (asked === undefined)
    return wrongIn(at)("size", `Give one of ${sizes.map((each) => `{ w: ${each.w}, h: ${each.h} }`).join(", ")}.`)
  const now = doom.deckOf(at.view).size
  if (now.w === asked.w && now.h === asked.h) return undefined
  if (emptyIn(at.view) === undefined) return wrongIn(at)("size", keepsSize)
  return asked
}

const variables = defineOperation({
  name: "variables",
  fields: ["name", "size", "tempo", "key", "music", "level", "face"],
  writes: true,
  open: {},
  example: 'variables({ tempo: 124, music: "midnight" })',
  run: async (at, fields) => {
    only(at, fields, ["name", "size", "tempo", "key", "music", "level", "face"], "A film")
    const { name, size, tempo, key, music, level, face } = fields
    const wrong = wrongIn(at)
    if (music !== undefined && !filmMusic.some((track) => track === music))
      wrong("music", `Give one of ${listed(filmMusic)}.`)
    if (face != null && !filmFaces.some((each) => each === face)) wrong("face", `Give one of ${listed(filmFaces)}.`)
    if (level !== undefined && (typeof level !== "object" || level === null))
      wrong("level", "Give { music, moves }, each from 0 to 1.")
    const { music: loud, moves, ...other } = (level ?? {}) as Fields
    only(at, other, [], "level")
    const asSize = size === undefined ? undefined : sizeAsked(at, size)
    if (name !== undefined || asSize !== undefined)
      await at.edit({
        op: "variables",
        ...(name === undefined ? {} : { name: await freeName(at, name, asSize) }),
        ...(asSize === undefined ? {} : { size: asSize }),
      })
    const entries = { bpm: tempo, key, music, face, "level.music": loud, "level.moves": moves }
    const asked = Object.entries(entries).filter(([, value]) => value !== undefined)
    if (asked.length > 0) await at.step({ op: "film", entries: Object.fromEntries(asked) })
    const { w, h } = doom.deckOf(at.view).size
    return { name: doom.deckName(at.view), size: { w, h }, ...soundOf(at.view) }
  },
})

const moving =
  "The picture shows the moments that matter in each shot of layers, with the shot and its beat over each. film says how calm the film is and what each join carries."
const mostBeats = 12

function beatsAsked(at: OperationContext, shot: doom.NodeId, beats: unknown): readonly number[] | undefined {
  if (beats === undefined) return undefined
  const long = doom.propOf(at.view.nodes.get(shot), "timing")?.beats
  const wrong = wrongIn(at)
  if (long === undefined) return wrong("beats", "beats is for a shot of layers. A shot of a photo shows four moments.")
  const { from, to } = (typeof beats === "object" ? beats : {}) as Fields
  const asked: readonly unknown[] = Array.isArray(beats)
    ? beats
    : typeof from === "number" && typeof to === "number"
      ? Array.from({ length: mostBeats }, (_, each) => from + ((to - from) * each) / (mostBeats - 1))
      : [beats]
  const each = asked.flatMap((beat) => (typeof beat === "number" && beat >= 0 && beat <= long ? [beat] : []))
  if (each.length === 0 || each.length < asked.length)
    return wrong(
      "beats",
      `Give up to ${String(mostBeats)} beats of this shot, each from 0 to ${String(long)}, or { from, to }.`,
    )
  return each
}

const screenshot = defineOperation({
  name: "screenshot",
  fields: ["target", "beats", "formats"],
  open: {},
  example: "screenshot({ target: shot, beats: [2, 2.5, 3] })",
  run: async (at, { target, beats, formats, ...rest }) => {
    only(at, rest, ["target", "beats", "formats"], "screenshot")
    if (formats !== undefined && typeof formats !== "boolean")
      wrongIn(at)("formats", "Give true: the same picture in every format of the film.")
    if (formats === true) at.everyFormat()
    const photo = typeof target === "string" ? photosIn(at.view).get(target) : undefined
    if (photo !== undefined) return lookAt(at, photo)
    const flat = doom.slidesOf(at.view).filter(({ id }) => isFlat(at.view, id)).length
    if (target === undefined) {
      if (beats !== undefined) wrongIn(at)("beats", "Name the shot too: screenshot({ target: shot, beats }).")
      at.sheet()
      if (flat > 0)
        return flat === doom.slidesOf(at.view).length ? moving : `${moving} A shot of a photo is shown at four moments.`
    } else {
      const shot = shotNode(at, target)
      const asked = beatsAsked(at, shot, beats)
      at.screenshot(shot, screenshotWidths.usual, undefined, asked && { beats: asked.slice(0, mostBeats) })
      const left = (asked?.length ?? 0) - mostBeats
      if (left > 0)
        return `${moving} A picture holds ${String(mostBeats)} beats, so the last ${String(left)} are not in it.`
      if (isFlat(at.view, shot)) return moving
    }
    return "Each picture shows a shot at four moments, left to right, then down: its first frame, a third, two thirds, its last frame."
  },
})

const copy = defineOperation({
  name: "copy",
  fields: ["target", "targets"],
  writes: true,
  open: {},
  example: "copy({ target: shot })",
  run: async (at, fields) => {
    only(at, fields, ["target", "targets"], "copy")
    return roots(at, await at.edit({ ...targeted(fields), op: "copy" }))
  },
})

const own: readonly Operation[] = [insert, update, remove, get, variables, screenshot, copy]
const refusing: readonly string[] = ["exportDeck", "presentLink"]

const directing: readonly string[] = ["animate", "act", "camera", "shift", "same", "format"]

const verbs: readonly string[] = [...own.map(({ name }) => name), "move", ...directing, ...layerVerbs]

function filmOperationOf(verb: string, held: Operation): Operation | undefined {
  if (layerVerbs.includes(verb)) return onLayers(held)
  if (verb === "move") return movesLayers(held)
  const passes = held.product === "motion" || refusing.includes(verb)
  return own.find(({ name }) => name === verb) ?? (passes ? held : undefined)
}

export function operationIn(product: doom.Product, verb: string, held: Operation): Operation | string {
  if (held.readsNoDeck === true) return held
  if (product === "motion") {
    const own = filmOperationOf(verb, held)
    return own === undefined ? `A film takes no ${verb}. Use ${verbs.join(", ")}.` : heard(own)
  }
  return held.product === undefined ? held : `${verb} works in a film, and this file is none.`
}
