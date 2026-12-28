import * as doom from "@airdesign/doom"

import { checkTiming } from "./film-move-check.js"
import { layerBeside, markOf, plain } from "./film-marks.js"
import { colorOf, feelOf, starts } from "./film-moves.js"
import { type Fields, only, wrongIn } from "./film-photos.js"
import { timingOf } from "./film-problems.js"
import type { OperationContext } from "./operation.js"

type Look = NonNullable<doom.Timing["camera"]>[number]

const lookFields = [
  ...starts,
  "plus",
  "see",
  "follow",
  "fill",
  "x",
  "y",
  "w",
  "rotate",
  "for",
  "feel",
  "sound",
] as const
const joinFields = ["how", "layer", "side", "for", "feel", "sound"] as const
const soundFields = ["play", ...starts, "plus", "loud"] as const
const groundFields = ["look", "colors", "side", "turns"] as const
const turnFields = ["colors", "at", "after", "plus", "for", "feel", "side", "layer"] as const

export const wholeLength = (beats: number) => Math.ceil(Number((beats * 2).toFixed(3))) / 2

export function flatShot(at: OperationContext, shot: unknown): readonly [doom.NodeId, doom.Timing] {
  const node = at.node(shot, "shot")
  const slide = doom.slideOf(at.view, node.id) ?? node.id
  const timing = timingOf(at.view, slide)
  return timing === undefined
    ? wrongIn(at)("shot", `${slide} is a shot of a photo. Give a shot made of layers.`)
    : [slide, timing]
}

export function writeTiming(at: OperationContext, target: doom.NodeId, timing: doom.Timing) {
  checkTiming(at, timing)
  return at.step({ op: "film", shot: { target, timing } })
}

function seenIn(at: OperationContext, shot: doom.NodeId, see: unknown, field: string) {
  if (!Array.isArray(see)) return { see: layerBeside(at, field, see, shot) }
  const [first, ...also] = see.map((each: unknown, index) => layerBeside(at, `${field}.${String(index)}`, each, shot))
  if (first === undefined) return wrongIn(at)(field, "Give a layer or a list of layers.")
  return { see: first, ...(also.length === 0 ? {} : { also }) }
}

export function looksFrom(at: OperationContext, shot: doom.NodeId, moves: unknown): readonly Look[] {
  if (!Array.isArray(moves))
    return wrongIn(at)("moves", "Give a list such as [{ at: 0, see: page }, { at: 3, see: button }].")
  const looks: Look[] = []
  for (const [index, asked] of (moves as readonly unknown[]).entries()) {
    const field = `moves.${String(index)}`
    if (!plain(asked)) return wrongIn(at)(field, "Give { at, see } or { at, x, y, w }.")
    only(at, asked, lookFields, "A camera move")
    const { see, ...rest } = asked
    const given = starts.filter((name) => asked[name] !== undefined)
    if (given.length > 1) wrongIn(at)(`${field}.${given[1]!}`, `Say once when it starts: ${given.join(" or ")}.`)
    const [when = "at"] = given
    if (when !== "at")
      Object.assign(rest, { at: 0, [when]: markOf(at, `${field}.${when}`, asked[when], { layer: shot }) })
    if (see === undefined && asked.follow !== undefined)
      wrongIn(at)(`${field}.follow`, "follow goes beside see: the layer the camera keeps up with.")
    const fixed = (["x", "y", "w"] as const).find((name) => asked[name] !== undefined)
    if (asked.follow === true && fixed !== undefined)
      wrongIn(at)(
        `${field}.${fixed}`,
        "follow keeps the layer in the middle. Take x, y and w out, and say how close with fill.",
      )
    const { fill: _fill, follow: _follow, ...flat } = rest
    const { w, h } = doom.deckOf(at.view).size
    const whole = [see].flat().some((each) => each !== undefined && at.node(each, `${field}.see`).id === shot)
    const look = whole
      ? { ...flat, x: w / 2, y: h / 2, w }
      : { ...rest, ...(see === undefined ? {} : seenIn(at, shot, see, `${field}.see`)) }
    const feel = asked.feel === undefined ? {} : { feel: feelOf(at, `${field}.feel`, asked.feel) }
    looks.push({ ...look, ...feel } as unknown as Look)
  }
  return looks
}

const toldLook = ({ at, see, also = [], ...look }: Look) => ({
  ...((look.with ?? look.after ?? look.before) === undefined ? { at } : {}),
  ...look,
  ...(see === undefined ? {} : { see: also.length === 0 ? see : [see, ...also] }),
})

export function toldTiming(view: doom.Doom, shot: doom.NodeId) {
  const timing = timingOf(view, shot)
  return timing?.camera === undefined ? timing : { ...timing, camera: timing.camera.map(toldLook) }
}

export function soundsFrom(at: OperationContext, sounds: unknown, shot?: doom.NodeId): doom.Timing["sounds"] | null {
  const wrong = wrongIn(at)
  if (sounds === null || (Array.isArray(sounds) && sounds.length === 0)) return null
  if (!Array.isArray(sounds)) return wrong("sounds", 'Give a list such as [{ play: "glass", at: 4 }].')
  return sounds.map((asked: unknown, index) => {
    const field = `sounds.${String(index)}`
    if (!plain(asked) || asked.play === undefined) return wrong(`${field}.play`, "Say which sound it plays.")
    only(at, asked, soundFields, "A sound of a shot")
    const given = starts.filter((name) => asked[name] !== undefined)
    if (given.length !== 1)
      wrong(`${field}.at`, "Say once when it plays: at with a beat, or with, after or before a layer or a move.")
    const [mark] = given.filter((name) => name !== "at")
    if (mark === undefined) return asked
    if (shot === undefined) return wrong(`${field}.${mark}`, "The shot has no layers yet. Give at, or update the shot.")
    const named = markOf(at, `${field}.${mark}`, asked[mark], { layer: shot })
    if (named.move === undefined)
      return wrong(`${field}.${mark}`, `${named.layer} has no move. Give at, or a layer that moves.`)
    return { ...asked, [mark]: named }
  }) as unknown as doom.Timing["sounds"]
}

export function groundFrom(
  at: OperationContext,
  shot: doom.NodeId,
  ground: Fields,
): NonNullable<doom.Timing["ground"]> {
  only(at, ground, groundFields, "A ground that moves")
  if (ground.look === undefined)
    wrongIn(at)("ground.look", `Give ${doom.grounds.join(", ")}. Send the whole ground again: it is written anew.`)
  const shades = (field: string, colors: unknown) => {
    const list = Array.isArray(colors) ? colors.map(colorOf) : colors
    return Array.isArray(list) && (ground.look !== "dots" || list.length > 1)
      ? list
      : wrongIn(at)(
          field,
          "Give a list of colors: the ground first. For dots also their own color, and last the one they light up in.",
        )
  }
  const turned = (asked: unknown, index: number) => {
    const field = `ground.turns.${String(index)}`
    if (!plain(asked)) return wrongIn(at)(field, "Give { at, colors }, or { after: move, layer, colors }.")
    only(at, asked, turnFields, "A turn of the ground")
    if ((asked.at === undefined) === (asked.after === undefined))
      wrongIn(at)(`${field}.at`, "Say once when it starts: at a beat, or after a move.")
    if (asked.side !== undefined && asked.layer !== undefined)
      wrongIn(at)(`${field}.side`, "Give side or layer: it comes in from a side, or grows out of a layer.")
    return {
      ...asked,
      colors: shades(`${field}.colors`, asked.colors),
      ...(asked.after === undefined ? {} : { after: markOf(at, `${field}.after`, asked.after, { layer: shot }) }),
      ...(asked.layer === undefined ? {} : { layer: layerBeside(at, `${field}.layer`, asked.layer, shot) }),
      ...(asked.feel === undefined ? {} : { feel: feelOf(at, `${field}.feel`, asked.feel) }),
    }
  }
  const { turns } = ground
  if (turns !== undefined && !Array.isArray(turns)) wrongIn(at)("ground.turns", "Give a list of { at, colors }.")
  return {
    ...ground,
    colors: shades("ground.colors", ground.colors),
    ...(turns === undefined ? {} : { turns: (turns as readonly unknown[]).map(turned) }),
  } as unknown as NonNullable<doom.Timing["ground"]>
}

export function joinFrom(at: OperationContext, join: unknown): doom.Timing["join"] {
  const given = typeof join === "string" ? { how: join } : join
  if (!plain(given)) return wrongIn(at)("join", 'Give a word such as "match", or { how, layer, side, for, feel }.')
  only(at, given, joinFields, "join")
  if (given.how === undefined) wrongIn(at)("join.how", `Say how: ${doom.joins.join(", ")}.`)
  return {
    ...given,
    ...(given.layer === undefined ? {} : { layer: at.node(given.layer, "join.layer").id }),
    ...(given.feel === undefined ? {} : { feel: feelOf(at, "join.feel", given.feel) }),
  } as doom.Timing["join"]
}
