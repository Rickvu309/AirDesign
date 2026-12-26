import * as doom from "@airdesign/doom"

import { checkTiming } from "./film-move-check.js"
import { feelOf, layerBeside, plain, spotsOf } from "./film-moves.js"
import { type Fields, only, wrongIn } from "./film-photos.js"
import { timingOf } from "./film-problems.js"
import type { OperationContext } from "./operation.js"

type Look = NonNullable<doom.Timing["camera"]>[number]

const lookFields = ["at", "see", "fill", "x", "y", "w", "rotate", "for", "feel"] as const
const joinFields = ["how", "layer", "side", "for", "feel"] as const
const usualFill = 0.7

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

async function aroundAll(at: OperationContext, shot: doom.NodeId, asked: Fields, field: string) {
  const { see, fill = usualFill, ...look } = asked
  const layers = (see as readonly unknown[]).map((each, index) =>
    layerBeside(at, `${field}.see.${String(index)}`, each, shot),
  )
  if (layers.length === 0) return wrongIn(at)(`${field}.see`, "Give a layer or a list of layers.")
  if (typeof fill !== "number" || fill < 0.01 || fill > 10)
    return wrongIn(at)(`${field}.fill`, "Give a number from 0.01 to 10: 0.7 is most of the picture.")
  const spots = await spotsOf(at, layers)
  const { w: wide, h: tall } = doom.deckOf(at.view).size
  const [left, top] = [Math.min(...spots.map(({ x }) => x)), Math.min(...spots.map(({ y }) => y))]
  const w = Math.max(...spots.map((spot) => spot.x + spot.w)) - left
  const h = Math.max(...spots.map((spot) => spot.y + spot.h)) - top
  const across = Math.min(wide, Math.max(1, w, (h * wide) / tall) / fill)
  const inside = (middle: number, half: number, whole: number) => Math.min(whole - half, Math.max(half, middle))
  return {
    ...look,
    x: inside(left + w / 2, across / 2, wide),
    y: inside(top + h / 2, (across * tall) / wide / 2, tall),
    w: across,
  }
}

export async function looksFrom(at: OperationContext, shot: doom.NodeId, moves: unknown): Promise<readonly Look[]> {
  if (!Array.isArray(moves))
    return wrongIn(at)("moves", "Give a list such as [{ at: 0, see: page }, { at: 3, see: button }].")
  const looks: Look[] = []
  for (const [index, asked] of (moves as readonly unknown[]).entries()) {
    const field = `moves.${String(index)}`
    if (!plain(asked)) return wrongIn(at)(field, "Give { at, see } or { at, x, y, w }.")
    only(at, asked, lookFields, "A camera move")
    const { see, ...rest } = asked
    const { w, h } = doom.deckOf(at.view).size
    const whole = [see].flat().some((each) => each !== undefined && at.node(each, `${field}.see`).id === shot)
    const { fill: _fill, ...flat } = rest
    const look = whole
      ? { ...flat, x: w / 2, y: h / 2, w }
      : Array.isArray(see)
        ? await aroundAll(at, shot, asked, field)
        : { ...rest, ...(see === undefined ? {} : { see: layerBeside(at, `${field}.see`, see, shot) }) }
    const feel = asked.feel === undefined ? {} : { feel: feelOf(at, `${field}.feel`, asked.feel) }
    looks.push({ ...look, ...feel } as unknown as Look)
  }
  return looks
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
