import * as doom from "@airdesign/doom"

import { resizedParts } from "./drawing-size.js"
import { roomForWords } from "./film-button.js"
import { checkTiming } from "./film-move-check.js"
import { differsIn, plainIn } from "./film-formats.js"
import { plain } from "./film-marks.js"
import { keepMoves, layerIn, movesUnder } from "./film-moves.js"
import { type Fields, only, wrongIn } from "./film-photos.js"
import { filmProblems, timingOf } from "./film-problems.js"
import { shotFields } from "./film-shot-fields.js"
import { groundFrom, joinFrom, soundsFrom, toldTiming, wholeLength, writeTiming } from "./film-timing.js"
import type { Operation, OperationContext } from "./operation.js"
import { get } from "./operations/get.js"
import { insert } from "./operations/insert.js"
import { update } from "./operations/update.js"

const usualBeats = 8
const flatFields = ["name", "idea", "beats", "ground", "sound", "sounds", "bed", "join"] as const
const movingFields = ["look", "colors", "side", "turns"] as const
function nameOf(color: doom.Color): string {
  if (typeof color === "string") return color
  const tint = Math.round((color.tint ?? 0) * 100)
  return `${color.var}${tint === 0 ? "" : `${tint < 0 ? "" : "+"}${String(tint)}`}`
}
const ofPhotos = shotFields.filter((field) => !flatFields.some((own) => own === field))

export const asksFlat = (asked: Fields) => !ofPhotos.some((field) => asked[field] !== undefined)

export const isFlat = (view: doom.Doom, slide: doom.NodeId) => timingOf(view, slide) !== undefined

export const isBlank = (view: doom.Doom, slide: doom.NodeId) =>
  !isFlat(view, slide) && doom.childrenOf(view, slide).length === 0

export async function openBlank(at: OperationContext, id: unknown) {
  const node = id === undefined ? undefined : at.node(id, "target")
  if (node?.type === "slide" && isBlank(at.view, node.id)) await writeTiming(at, node.id, { beats: usualBeats })
}

function labelsOf(at: OperationContext, { name, idea, ground }: Fields) {
  for (const [field, value] of Object.entries({ name, idea }))
    if (value !== undefined && typeof value !== "string") wrongIn(at)(field, `Give ${field} as words.`)
  if (
    ground === null ||
    (typeof ground === "string" && !/^#[\da-f]{6}([\da-f]{2})?$/i.test(ground) && doom.namedColor(ground) === undefined)
  )
    wrongIn(at)("ground", "Give a hex of six digits, one of the film's colors, or a fill as a slide takes it.")
  return {
    ...(name === undefined ? {} : { name: name as string }),
    ...(idea === undefined ? {} : { notes: idea as string }),
  }
}

async function painted(at: OperationContext, target: doom.NodeId, { ground }: Fields) {
  if (ground === undefined) return
  const { ground: was, ...timing } = timingOf(at.view, target)!
  const moving =
    plain(ground) && movingFields.some((field) => field in ground) ? groundFrom(at, target, ground) : undefined
  if (moving !== undefined) await writeTiming(at, target, { ...timing, ground: moving })
  else if (was !== undefined) await writeTiming(at, target, timing)
  await at.edit({ op: "update", target, fill: moving === undefined ? ground : nameOf(moving.colors[0]!) })
}

function timingFrom(at: OperationContext, was: doom.Timing, asked: Fields, shot?: doom.NodeId): doom.Timing {
  const { beats, sound, sounds, bed, join } = asked
  const next = {
    ...was,
    ...(beats === undefined ? {} : { beats: typeof beats === "number" ? wholeLength(beats) : beats }),
    ...(sound === undefined ? {} : { sound }),
    ...(sounds === undefined ? {} : { sounds: soundsFrom(at, sounds, shot) }),
    ...(bed === undefined ? {} : { bed }),
    ...(join === undefined ? {} : { join: join === null || join === "cut" ? null : joinFrom(at, join) }),
  }
  return Object.fromEntries(
    Object.entries(next).filter(([name, value]) => value !== null || name === "beats"),
  ) as doom.Timing
}

export const insertFlat = (at: OperationContext, empty: doom.NodeId | undefined, asked: Fields) =>
  at.allOrNothing(() => madeFlat(at, empty, asked))

export function shotBefore(at: OperationContext, before: unknown, moved: readonly unknown[] = []): doom.NodeId | null {
  const next = at.node(before, "before").id
  const shots = doom.slidesOf(at.view).map(({ id }) => id)
  if (!shots.includes(next)) wrongIn(at)("before", `${next} is a layer. Name the shot that this one goes before.`)
  return shots.slice(0, shots.indexOf(next)).findLast((id) => !moved.includes(id)) ?? null
}

async function madeFlat(at: OperationContext, empty: doom.NodeId | undefined, asked: Fields) {
  only(at, asked, ["after", ...flatFields], "A shot made of layers")
  const { after } = asked
  const timing = timingFrom(at, { beats: usualBeats }, asked)
  checkTiming(at, timing)
  const place = after === undefined ? {} : { after: after === null ? null : at.node(after, "after").id }
  const added = await at.step({
    op: "film",
    shot: { ...place, ...(empty === undefined ? {} : { target: empty }), ...labelsOf(at, asked), timing },
  })
  const shot = empty ?? added.find((id) => at.view.nodes.get(id)?.type === "slide")
  if (shot !== undefined) await painted(at, shot, asked)
  return shot
}

export const updateFlat = (at: OperationContext, target: doom.NodeId, asked: Fields) =>
  at.allOrNothing(async () => {
    only(at, asked, flatFields, "A shot made of layers")
    const { beats, sound, sounds, bed, join } = asked
    if ([beats, sound, sounds, bed, join].some((value) => value !== undefined))
      await writeTiming(at, target, timingFrom(at, timingOf(at.view, target)!, asked, target))
    const labels = labelsOf(at, asked)
    if (Object.keys(labels).length > 0) await at.step({ op: "film", shot: { target, ...labels } })
    await painted(at, target, asked)
  })

export const insertLayer = (at: OperationContext, fields: Fields) => at.allOrNothing(() => madeLayer(at, fields))

function inOwnWords({ rotate, ...fields }: Fields): Fields {
  return rotate === undefined ? fields : { rotation: rotate, ...fields }
}

async function madeLayer(at: OperationContext, fields: Fields) {
  const { above, under, ...asked } = inOwnWords(fields)
  for (const [field, value] of Object.entries({ above, under }))
    if (value === null) wrongIn(at)(field, `Give the layer that this one goes ${field}.`)
  if (above !== undefined && under !== undefined) wrongIn(at)("under", "Give above or under, not both.")
  const beside = above ?? under
  const near = beside === undefined ? undefined : layerIn(at, beside, above === undefined ? "under" : "above")
  const holder = near === undefined ? undefined : doom.parentOf(at.view.nodes.get(near))?.id
  if (holder !== undefined && asked.parent !== undefined && at.node(asked.parent, "parent").id !== holder)
    wrongIn(at)("parent", `${String(near)} lies in ${holder}. Leave parent out, or give that one.`)
  const parent = asked.parent ?? holder
  if (parent === undefined) wrongIn(at)("parent", "Give the shot, or a frame in it, that holds this layer.")
  await openBlank(at, parent)
  inFlat(at, parent, "parent")
  const id = await insert.run(at, { ...asked, ...worded(asked), parent } as never)
  if (near !== undefined && typeof id === "string")
    await at.edit({ op: "move", targets: [id], ...(above === undefined ? { before: near } : { after: near }) })
  return id
}

function inFlat(at: OperationContext, id: unknown, field: string) {
  const node = at.node(id, field)
  const slide = doom.slideOf(at.view, node.id) ?? node.id
  if (!isFlat(at.view, slide))
    wrongIn(at)(field, `${slide} is a shot of a photo. Layers go in a shot made without one: insert({ kind: "shot" }).`)
}

const boldLines = (text: string) =>
  text.replace(/\*\*([^*]+)\*\*/g, (_all, bold: string) =>
    bold
      .split("\n")
      .map((line) => (line.trim() === "" ? line : `**${line}**`))
      .join("\n"),
  )

const worded = ({ text }: Fields): Fields =>
  text === undefined ? {} : { text: typeof text === "string" ? boldLines(text) : text }

const mostScaled = 100

async function scaled(at: OperationContext, target: unknown, by: unknown) {
  if (typeof by !== "number" || by < 1 / mostScaled || by > mostScaled)
    wrongIn(at)("scale", "Give how many times as large, such as 1.5: the layer and all that is in it.")
  await at.step({ op: "film", scaled: { target: layerIn(at, target), by: by as number } })
}

export const updateLayer = (at: OperationContext, { scale, ...fields }: Fields) =>
  at.allOrNothing(async () => {
    const own = inOwnWords(fields)
    const { target, targets, text, ...looks } = own
    const words = worded({ text })
    if (scale !== undefined)
      for (const each of [target, ...(Array.isArray(targets) ? targets : [targets])])
        if (each !== undefined) await scaled(at, each, scale)
    if (scale === undefined || Object.keys({ ...looks, ...words }).length > 0) {
      const [was, asked] = [at.view, { ...own, ...words }]
      const parts = resizedParts(at, target, asked)
      await update.run(at, asked as never)
      for (const [part, box] of parts) await at.edit({ op: "update", target: part, box })
      const isPlaced = [scale, looks.box, looks.size].some((each) => each !== undefined)
      if (typeof text === "string" && !isPlaced) await roomForWords(at, was, at.node(target, "target").id)
    }
  })

export async function readFlat(at: OperationContext, target: unknown, limit?: unknown) {
  const node = at.node(target, "target")
  const read = (await get.run(at, { target, ...(limit === undefined ? {} : { limit }) } as never)) as Fields
  const moves = Object.fromEntries(movesUnder(at.view, node.id).map(([id, motion]) => [id, plainIn(motion)]))
  const formats = differsIn(at.view, node.id)
  if (node.type !== "slide") return { ...read, moves, ...formats }
  return {
    ...read,
    ...plainIn(toldTiming(at.view, node.id)!),
    moves,
    ...formats,
    problems: filmProblems(at.view, [node.id]),
  }
}

export const layerVerbs: readonly string[] = ["group", "ungroup", "replace", "reorder", "balance", "draw", "split"]

const idIn = (now: unknown) => (typeof now === "object" && now !== null && "id" in now ? now.id : now)

export function onLayers(held: Operation): Operation {
  if (held.readsNoDeck === true) return held
  return {
    ...held,
    run: async (at, fields) => {
      const { target, targets, parent } = fields as Fields
      const named = [target, ...(Array.isArray(targets) ? targets : [targets]), parent]
      await openBlank(at, parent)
      for (const id of named.filter((each) => each !== undefined)) inFlat(at, id, "target")
      if (held.name !== "replace" && held.name !== "split") return held.run(at, fields)
      const was = at.node(target, "target").id
      const motion = doom.propOf(at.view.nodes.get(was), "motion")
      const now = await held.run(at, fields)
      const id = idIn(now)
      if (typeof id === "string") await keepMoves(at, was, motion ?? { moves: [] }, at.node(id, "target").id)
      return now
    },
  }
}

export function movesLayers(held: Operation): Operation {
  if (held.readsNoDeck === true) return held
  return {
    ...held,
    run: (at, fields) => {
      const { target, targets, parent, after, before, above, under } = fields as Fields
      const isShot = (id: unknown) => typeof id === "string" && at.view.nodes.get(id as doom.NodeId)?.type === "slide"
      if (parent !== undefined) inFlat(at, parent, "parent")
      const named = [target, ...(Array.isArray(targets) ? targets : [targets]), after, before, above, under]
      for (const id of named) if (id != null && !isShot(id)) inFlat(at, id, "target")
      const moved = [target, ...(Array.isArray(targets) ? targets : [targets])].filter((id) => id !== undefined)
      if (!isShot(before) || after !== undefined || !moved.every(isShot)) return held.run(at, fields)
      const { before: _before, ...others } = fields as Fields
      return held.run(at, { ...others, after: shotBefore(at, before, moved) } as never)
    },
  }
}
