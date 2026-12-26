import { readStoredPicture, screenshotWidths, type StoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { filmMusic, photoColors } from "@airdesign/taste"

import { refused } from "./answer.js"
import { filmProblems, shotIn } from "./film-problems.js"
import { type Photos, photoOf, shotFields, shotFrom, toldShot } from "./film-shot-fields.js"
import { pictureProblem } from "./named-image.js"
import { presentOnlyNote } from "./page-refusals.js"
import { defineOperation, type Operation, type OperationContext, roots, targeted } from "./operation.js"

type Fields = Readonly<Record<string, unknown>>
type Photo = NonNullable<ReturnType<Photos["get"]>>

const first = { bpm: 120, key: 0, music: "juice", level: 0.8 } as const
const thickness = { cut: 0.12, whole: 0.05 } as const
const seenAt = 160

const wideOf = (view: doom.Doom) => doom.propOf(doom.deckNode(view), "film")
const photosIn = (view: doom.Doom): Photos => new Map(doom.materialsOf(wideOf(view)))
const wrongIn = (at: OperationContext) => (field: string, note: string) => at.refuse(refused("field", { field, note }))

const listed = (names: readonly string[]) => names.join(", ")

function only(at: OperationContext, fields: Fields, names: readonly string[], what: string) {
  const unknown = Object.keys(fields).find((name) => !names.includes(name))
  if (unknown !== undefined)
    wrongIn(at)(
      unknown,
      presentOnlyNote(at.product, unknown) ?? `${what} takes no ${unknown}. Its fields: ${listed(names)}.`,
    )
}

async function colorsOf(at: OperationContext, asset: string): Promise<readonly doom.Hex[]> {
  const picture = readStoredPicture(asset)
  const pixels = picture === undefined ? undefined : await at.traceImage(picture, seenAt)
  if (pixels === "many")
    return wrongIn(at)("image", "This call has added as many photos as it can. Add this one in the next call.")
  return photoColors(typeof pixels === "object" ? pixels.rgba : [])
}

const photoFields = ["name", "image", "cutOut", "thick", "core", "colors"] as const
const mostThick = 2
const mostColors = 8
const isHex = (value: unknown) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)

function lookedAt(at: OperationContext, { thick, core, colors }: Fields) {
  const wrong = wrongIn(at)
  if (thick !== undefined && !(typeof thick === "number" && thick >= 0 && thick <= mostThick))
    wrong("thick", `Give a number from 0 to ${String(mostThick)}.`)
  if (core != null && !isHex(core)) wrong("core", "Give a color as #rrggbb.")
  if (colors === undefined) return
  if (!Array.isArray(colors) || colors.length === 0 || colors.length > mostColors || !colors.every(isHex))
    wrong("colors", `Give 1 to ${String(mostColors)} colors, each as #rrggbb.`)
}

const spoken = (name: unknown) => (typeof name === "string" && name.trim() !== "" ? name : undefined)

async function insertPhoto(at: OperationContext, { kind: _kind, ...asked }: Fields) {
  const wrong = wrongIn(at)
  only(at, asked, photoFields, "A photo")
  lookedAt(at, asked)
  const { image, cutOut = true, name, colors, ...rest } = asked
  if (typeof image !== "string")
    return wrong(
      "image",
      "Give a picture's https address, a name photos() gave, or the image hash of an uploaded photo.",
    )
  if (typeof cutOut !== "boolean") return wrong("cutOut", "Give true to lift the product off its background, or false.")
  const images = await at.images([image], "image")
  const problem = pictureProblem(image, "image", images)
  if (problem !== undefined) return at.refuse(problem)
  const found = images.get(image)
  if (found?.ok !== true) return wrong("image", "This picture could not be used.")
  const id = `photo-${found.asset.slice(0, 16)}`
  const held = photosIn(at.view).get(id)
  const cut = !cutOut || held?.made?.cut !== undefined ? undefined : await cutOf(at, found.asset, found.alpha === true)
  const { cut: was, ...others } = held?.made ?? {}
  const lifts = cutOut ? (cut ?? was) : undefined
  const made = { ...others, ...(lifts === undefined ? {} : { cut: lifts }) }
  const lifted = lifts !== undefined || found.alpha === true
  const same = held !== undefined && lifts === was
  const photo = {
    ...held,
    thick: same ? held.thick : lifted ? thickness.cut : thickness.whole,
    name: spoken(name) ?? held?.name ?? found.brand?.name ?? "Photo",
    from: { media: found.asset },
    made: Object.keys(made).length === 0 ? undefined : made,
    colors: colors ?? held?.colors ?? (await colorsOf(at, lifts ?? found.asset)),
    ...rest,
  }
  const next = Object.fromEntries(Object.entries(photo).filter(([, value]) => value !== undefined)) as Photo
  await at.step({
    op: "film",
    entries: held === undefined ? { [`material.${id}`]: next } : photoEntries(at.view, id, next),
  })
  return id
}

async function cutOf(at: OperationContext, asset: StoredPicture, clear: boolean): Promise<string | undefined> {
  if (clear || at.photo === undefined) return undefined
  const cut = await at.photo.bake(asset, { cutOut: {} })
  if (cut.ok) return cut.asset
  at.swapped([`The photo stays whole, with its background: ${cut.note}`])
  return undefined
}

function photoEntries(view: doom.Doom, was: string, next: Photo): Fields {
  const changes = Object.fromEntries(
    [...photosIn(view)].flatMap(([id, held]) => {
      if (id === was) return [[`material.${id}`, next]]
      return photoOf(photosIn(view), id).photo === was ? [[`material.${id}`, { ...next, colors: held.colors }]] : []
    }),
  )
  return changes
}

async function updatePhoto(at: OperationContext, id: string, held: Photo, asked: Fields) {
  only(at, asked, ["name", "thick", "core", "colors"], "A photo")
  lookedAt(at, asked)
  const { core, ...rest } = asked
  const { core: was, ...kept } = held
  const inside = core === undefined ? was : core
  const next = { ...kept, ...rest, ...(inside == null ? {} : { core: inside }) } as Photo
  await at.step({ op: "film", entries: photoEntries(at.view, id, next) })
}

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
  const gone = castsOf(shotIn(view, target)).filter(
    (cast) => photoOf(photos, cast).paint !== undefined && !used.has(cast),
  )
  return Object.fromEntries(gone.map((id) => [`material.${id}`, null]))
}

const emptyIn = (view: doom.Doom) => doom.slidesOf(view).find(({ id }) => doom.childrenOf(view, id).length === 0)?.id

async function writeShot(at: OperationContext, target: doom.NodeId | undefined, asked: Fields) {
  const { after, name, idea, ...look } = asked
  const place = after === undefined ? {} : { after: after === null ? null : at.node(after, "after").id }
  const labels = { name: said(at, "name", name), notes: said(at, "idea", idea) }
  const was = target === undefined ? undefined : shotIn(at.view, target)
  const drawn = Object.keys(look).length > 0 || was === undefined
  const made = drawn ? shotFrom(look, was, photosIn(at.view), wrongIn(at)) : undefined
  return at.step({
    op: "film",
    ...(made === undefined
      ? {}
      : { entries: { ...paintsLeft(at.view, target, made.shot), ...entriesOf(made.paints) } }),
    shot: {
      ...place,
      ...(target === undefined ? {} : { target }),
      ...(labels.name === undefined ? {} : { name: labels.name }),
      ...(labels.notes === undefined ? {} : { notes: labels.notes }),
      ...(made === undefined ? {} : { props: made.shot }),
    },
  })
}

function shotNode(at: OperationContext, target: unknown): doom.NodeId {
  const node = at.node(target, "target")
  return doom.slideOf(at.view, node.id) ?? node.id
}

const insert = defineOperation({
  name: "insert",
  fields: ["kind", "after", "image", "cutOut", "thick", "core", "colors", ...shotFields],
  writes: true,
  open: {},
  example: 'insert({ kind: "shot", photo, words: "KITE", camera: "push" })',
  run: async (at, fields) => {
    const { kind, ...asked } = fields
    if (kind === "photo") {
      const id = await insertPhoto(at, asked)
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
  fields: ["target", "thick", "core", "colors", ...shotFields],
  writes: true,
  open: {},
  example: 'update({ target: shot, camera: "circle" })',
  run: async (at, { target, ...asked }) => {
    const photo = typeof target === "string" ? photosIn(at.view).get(target) : undefined
    if (photo !== undefined) return updatePhoto(at, target as string, photo, asked)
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
  [...photos].flatMap(([id, { name, from, made, thick, core, colors }]) =>
    photoOf(photos, id).paint !== undefined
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
  fields: ["name", "tempo", "key", "music", "level"],
  writes: true,
  open: {},
  example: 'variables({ tempo: 124, music: "midnight" })',
  run: async (at, fields) => {
    only(at, fields, ["name", "tempo", "key", "music", "level"], "A film")
    const { name, tempo, key, music, level } = fields
    const wrong = wrongIn(at)
    if (music !== undefined && !filmMusic.some((track) => track === music))
      wrong("music", `Give one of ${listed(filmMusic)}.`)
    if (level !== undefined && (typeof level !== "object" || level === null))
      wrong("level", "Give { music, moves }, each from 0 to 1.")
    const { music: loud, moves, ...other } = (level ?? {}) as Fields
    only(at, other, [], "level")
    if (name !== undefined) await at.edit({ op: "variables", name })
    const entries = { bpm: tempo, key, music, "level.music": loud, "level.moves": moves }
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
  run: (at, { target, ...rest }) => {
    only(at, rest, ["target"], "screenshot")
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
