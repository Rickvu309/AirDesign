import * as doom from "@airdesign/doom"

import { refused, type Answer } from "./answer.js"
import { listed } from "./film-photos.js"
import { named } from "./layer-words.js"

export const formats = { "16:9": "wide", "9:16": "tall", "1:1": "square" } as const satisfies Readonly<
  Record<string, doom.FilmShape>
>
export const formatNames = Object.keys(formats) as readonly (keyof typeof formats)[]

export const formatOf = (shape: doom.FilmShape) => formatNames.find((name) => formats[name] === shape)!

export const inFormat: readonly string[] = [
  ...["format", "update", "move", "animate", "camera", "balance"],
  ...["get", "find", "screenshot"],
]

export const plainIn = <Held extends { readonly shapes?: unknown }>({ shapes: _shapes, ...plain }: Held) => plain

const ownIn = (view: doom.Doom, id: doom.NodeId) => doom.propOf(view.nodes.get(id), "motion")?.shapes ?? {}

export function differsIn(view: doom.Doom, id: doom.NodeId): Readonly<Record<string, unknown>> {
  if (view.nodes.get(id)?.type === "slide") {
    const film = doom.shapesIn(view)
    return film.length === 0 ? {} : { formats: film.map(formatOf) }
  }
  const own = Object.entries(ownIn(view, id)).map(([shape, held]) => [formatOf(shape as doom.FilmShape), held])
  return own.length === 0 ? {} : { formats: Object.fromEntries(own) }
}

const mostNames = 3

const cameraOf = (view: doom.Doom, id: doom.NodeId) => doom.propOf(view.nodes.get(id), "timing")?.camera

export function alsoIn(was: doom.Doom, now: doom.Doom, seen: boolean): readonly string[] {
  const shapes = doom.shapesIn(now)
  if (shapes.length === 0) return []
  const touched = [...now.nodes.values()].filter((node) => was.nodes.get(node.id) !== node).map(({ id }) => id)
  const cameras = touched.some(
    (id) =>
      !doom.sameValue(cameraOf(was, id) ?? [], cameraOf(now, id) ?? []) &&
      shapes.some((shape) => doom.propOf(now.nodes.get(id), "timing")?.shapes?.[shape]?.camera !== undefined),
  )
  const own = touched.filter((id) => shapes.some((shape) => ownIn(now, id)[shape] !== undefined))
  const fresh = touched.filter((id) => !was.nodes.has(id) && now.nodes.get(id)?.type !== "slide").length
  const names = [...own.slice(0, mostNames).map((id) => named(now, id)), ...(cameras ? ["the camera"] : [])]
  const more = own.length > mostNames ? ` and ${String(own.length - mostNames)} more` : ""
  return [
    `The film is also in ${listed(shapes.map(formatOf))}, with these words, beats and sounds.`,
    ...(names.length === 0 ? [] : [`What was set there for ${names.join(", ")}${more} stays.`]),
    ...(fresh === 0 ? [] : [`Layers new in this call have no place of their own there yet: ${String(fresh)}.`]),
    ...doom
      .lostSights(was, now)
      .map(
        (shape) =>
          `The camera in ${formatOf(shape)} looked at a layer that is gone now: set it again with format({ to: "${formatOf(shape)}" }) and camera.`,
      ),
    ...(seen ? [] : ["Look at every format: screenshot({ formats: true })."]),
  ]
}

const same: Readonly<Record<doom.NotKept["why"], string>> = {
  layers:
    "Every format has the same layers in the same order. Change them in a call without format, and hide what one format doesn't need: update({ target, hidden: true }).",
  words:
    "The words are the same in every format. Here only the line breaks can differ, between two words and not inside a link. Change words in a call without format.",
  lines:
    "A line can't break inside a point of a list here. Give the text another width, and it wraps by itself: update({ target, box: { w: 800 } }).",
  sizes: "One text has one size here, so all its parts grow together. Give the whole text one new size.",
  moves:
    "Every format has the same moves at the same beats. Here a move can go somewhere else: animate({ target: { layer, move: 1 }, to: { x: 80 } }), with the ids from get({ target: layer }).moves[layer].moves. Add, remove or time moves in a call without format.",
  timing: "The beats, the sound and the joins are the same in every format. Change them in a call without format.",
  look: "Colors, pictures and looks are the same in every format. Here places, sizes, line breaks, alignment, layout, corners, hidden and the camera can differ. Change the rest in a call without format.",
}

export function notKept(source: doom.Doom, { node, why, prop }: doom.NotKept): Answer {
  const what = prop === undefined ? "" : ` (${prop})`
  return refused("field", { note: `${named(source, node)}${what}: ${same[why]}` })
}
