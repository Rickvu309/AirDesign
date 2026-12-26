import { screenshotWidths } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { filmFaces, filmMusic } from "@airdesign/taste"

import {
  type Fields,
  insertPhoto,
  lookAt,
  listed,
  only,
  photosIn,
  thickness,
  updatePhoto,
  wideOf,
  wrongIn,
} from "./film-photos.js"
import { placedShot, placesOf } from "./film-place.js"
import { filmProblems, shotIn } from "./film-problems.js"
import { type Photos, photoOf, shotFields, shotFrom, toldShot } from "./film-shot-fields.js"
import { defineOperation, type Operation, type OperationContext, roots, targeted } from "./operation.js"

const first = { bpm: 120, key: 0, music: "juice", level: 0.8 } as const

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

const emptyIn = (view: doom.Doom) => doom.slidesOf(view).find(({ id }) => doom.childrenOf(view, id).length === 0)?.id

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

const insert = defineOperation({
  name: "insert",
  fields: ["kind", "after", "image", "cutOut", "thick", "core", "colors", "sides", ...shotFields],
  writes: true,
  open: {},
  example: 'insert({ kind: "shot", photo, words: "KITE", camera: "push" })',
  run: async (at, fields) => {
    const { kind, ...asked } = fields
    if (kind === "photo") {
      const id = await insertPhoto(at, asked)
      if (asked.cutOut !== undefined || asked.thick !== undefined) await readAgain(at, id)
      at.named(asked.name, [id])
      return id
    }
    if (kind !== "shot")
      return wrongIn(at)("kind", 'A film takes insert({ kind: "photo" }) and insert({ kind: "shot" }).')
    only(at, asked, ["after", ...shotFields], "A shot")
    const empty = asked.after === undefined ? emptyIn(at.view) : undefined
    const added = await writeShot(at, empty, asked)
    const shot = empty ?? added.find((id) => at.view.nodes.get(id)?.type === "slide")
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
    only(at, asked, shotFields, "A shot")
    await writeShot(at, shot, asked)
    return undefined
  },
})

const remove = defineOperation({
  name: "remove",
  fields: ["target", "targets"],
  writes: true,
  open: {},
  example: "remove({ target: shot })",
  run: async (at, fields) => {
    const { targets } = targeted(fields)
    const photos = photosIn(at.view)
    const gone = (targets as readonly unknown[]).filter((id): id is string => typeof id === "string" && photos.has(id))
    if (gone.length === 0) {
      await at.edit({ ...targeted(fields), op: "remove" })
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
    const shots = (targets as readonly unknown[]).filter((id) => !gone.includes(id as string))
    if (shots.length > 0) await at.edit({ targets: shots, op: "remove" })
  },
})

function soundOf(view: doom.Doom) {
  const wide = wideOf(view)
  return {
    tempo: wide?.bpm ?? first.bpm,
    key: wide?.key ?? first.key,
    music: wide?.music ?? first.music,
    ...(wide?.face === undefined ? {} : { face: wide.face }),
    level: { music: wide?.["level.music"] ?? first.level, moves: wide?.["level.moves"] ?? first.level },
  }
}

const rounded = (value: number) => Math.round(value * 100) / 100

function shotsOf(view: doom.Doom) {
  const { tempo } = soundOf(view)
  let beat = 0
  return doom.slidesOf(view).map((slide) => {
    const beats = shotIn(view, slide.id)?.beats ?? 0
    const idea = doom.propOf(slide, "notes")?.chars
    const starts = rounded((beat * 60) / tempo)
    beat += doom.propOf(slide, "skipped") === true ? 0 : beats
    return {
      id: slide.id,
      name: doom.propOf(slide, "name") ?? "",
      ...(idea === undefined || idea === "" ? {} : { idea }),
      beats,
      starts,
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
  fields: ["target"],
  open: {},
  example: "get().shots",
  run: (at, { target, ...rest }) => {
    only(at, rest, ["target"], "get")
    at.read()
    const { view } = at
    const photos = photosIn(view)
    if (typeof target === "string" && photos.has(target)) return toldPhotos(photos).find(({ id }) => id === target)
    const shots = shotsOf(view)
    if (target === undefined) {
      const { w, h } = doom.deckOf(view).size
      return {
        name: doom.deckName(view),
        product: at.product,
        size: { w, h },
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
    return {
      ...shots.find(({ id }) => id === slide),
      ...(shot === undefined ? {} : toldShot(shot, photos)),
      problems: filmProblems(view, [slide]),
    }
  },
})

const variables = defineOperation({
  name: "variables",
  fields: ["name", "tempo", "key", "music", "level", "face"],
  writes: true,
  open: {},
  example: 'variables({ tempo: 124, music: "midnight" })',
  run: async (at, fields) => {
    only(at, fields, ["name", "tempo", "key", "music", "level", "face"], "A film")
    const { name, tempo, key, music, level, face } = fields
    const wrong = wrongIn(at)
    if (music !== undefined && !filmMusic.some((track) => track === music))
      wrong("music", `Give one of ${listed(filmMusic)}.`)
    if (face != null && !filmFaces.some((each) => each === face)) wrong("face", `Give one of ${listed(filmFaces)}.`)
    if (level !== undefined && (typeof level !== "object" || level === null))
      wrong("level", "Give { music, moves }, each from 0 to 1.")
    const { music: loud, moves, ...other } = (level ?? {}) as Fields
    only(at, other, [], "level")
    if (name !== undefined) await at.edit({ op: "variables", name })
    const entries = { bpm: tempo, key, music, face, "level.music": loud, "level.moves": moves }
    const asked = Object.entries(entries).filter(([, value]) => value !== undefined)
    if (asked.length > 0) await at.step({ op: "film", entries: Object.fromEntries(asked) })
    return { name: doom.deckName(at.view), ...soundOf(at.view) }
  },
})

const screenshot = defineOperation({
  name: "screenshot",
  fields: ["target"],
  open: {},
  example: "screenshot({ target: shot })",
  run: async (at, { target, ...rest }) => {
    only(at, rest, ["target"], "screenshot")
    const photo = typeof target === "string" ? photosIn(at.view).get(target) : undefined
    if (photo !== undefined) return lookAt(at, photo)
    if (target === undefined) at.sheet()
    else at.screenshot(shotNode(at, target), screenshotWidths.usual)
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
const shared: readonly string[] = ["move"]
const refusing: readonly string[] = ["exportDeck", "presentLink"]

export const filmVerbs: readonly string[] = [...own.map(({ name }) => name), ...shared]

export function filmOperationOf(verb: string, held: Operation): Operation | undefined {
  return own.find(({ name }) => name === verb) ?? ([...shared, ...refusing].includes(verb) ? held : undefined)
}
