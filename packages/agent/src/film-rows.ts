import * as doom from "@airdesign/doom"

import { layerBeside, motionOf } from "./film-marks.js"
import { movedFrom, namesPlace, nextMoveId, starts } from "./film-moves.js"
import { type Fields, only, wrongIn } from "./film-photos.js"
import { spotsOf } from "./film-spots.js"
import type { OperationContext } from "./operation.js"

type Made = readonly [doom.NodeId, doom.Move]

const leaving = { share: 0.7, least: 0.3 } as const
const golden = 0.618_034
const tidy = (value: number) => Math.round(value * 1_000) / 1_000

const ranks: Readonly<Record<string, (at: number, count: number) => number>> = {
  first: (at) => at,
  last: (at, count) => count - 1 - at,
  middle: (at, count) => Math.abs(at - (count - 1) / 2),
  edges: (at, count) => (count - 1) / 2 - Math.abs(at - (count - 1) / 2),
  mixed: (at, count) => {
    const spread = Array.from({ length: count }, (_, each) => (each * golden) % 1)
    return spread.filter((each) => each < spread[at]!).length
  },
}

async function delaysOf(
  at: OperationContext,
  layers: readonly doom.NodeId[],
  { every, order = "first", near }: Fields,
): Promise<readonly number[]> {
  const wrong = wrongIn(at)
  if (typeof every !== "number" || every < 0)
    return wrong("every", "Give the beats between one layer and the next, such as 0.1.")
  if (near !== undefined) {
    const from = layerBeside(at, "near", near, layers[0]!)
    const [center, ...middles] = (await spotsOf(at, [from, ...layers])).map(({ middle }) => middle)
    const far = middles.map(({ x, y }) => Math.round(Math.hypot(x - center!.x, y - center!.y)))
    const steps = [...new Set(far)].toSorted((one, other) => one - other)
    return far.map((each) => steps.indexOf(each) * every)
  }
  const rank = typeof order === "string" ? ranks[order] : undefined
  if (rank === undefined) return wrong("order", `Give one of ${doom.partOrders.join(", ")}.`)
  const each = layers.map((_, index) => rank(index, layers.length))
  const first = Math.min(...each)
  return each.map((one) => (one - first) * every)
}

function wayOut(at: OperationContext, layer: doom.NodeId, { leave, ...asked }: Fields): Fields {
  only(at, asked, [...starts, "plus", "for", "feel", "every", "order", "near"], "A layer that leaves")
  if (leave !== true && typeof leave !== "number")
    wrongIn(at)("leave", "Give the beat, or true beside after, before or with.")
  const here = doom.slideOf(at.view, layer)
  const comes = motionOf(at.view, layer).moves.find(
    ({ from }) => from !== undefined && (from.as === undefined || doom.slideOf(at.view, from.as) === here),
  )
  const { count: _count, text: _text, stay: _stay, word: _word, ...pose } = comes?.from ?? {}
  if (comes === undefined || Object.keys(pose).length === 0)
    return wrongIn(at)("leave", `${layer} has no entrance to go back through. Say where it goes with to.`)
  const long = comes.for ?? 1
  const { by, part, side, pivot, pin, bend, out, every, order, near } = comes
  const kept = Object.entries({ by, part, side, pivot, pin, bend, out, every, order, near })
  return {
    ...Object.fromEntries(kept.filter(([, value]) => value !== undefined)),
    ...(long === 0
      ? { for: 0, feel: "cut" }
      : { for: tidy(Math.max(Math.min(long, leaving.least), long * leaving.share)), feel: "guided" }),
    ...asked,
    ...(typeof leave === "number" ? { at: leave } : {}),
    to: pose,
  }
}

export async function madeMoves(
  at: OperationContext,
  layers: readonly doom.NodeId[],
  asked: Fields,
): Promise<readonly Made[]> {
  const spots = namesPlace(asked) ? await spotsOf(at, layers) : []
  const isRow = layers.length > 1 && asked.every !== undefined && asked.by === undefined
  const { every: _every, order: _order, near: _near, ...alike } = asked
  const said = isRow ? alike : asked
  const made = layers.map((layer, index): Made => {
    const id = nextMoveId(at, layer)
    const own = said.leave === undefined ? said : wayOut(at, layer, said)
    return [layer, { ...movedFrom(at, own, { layer, move: id, spot: spots[index] }), id } as doom.Move]
  })
  if (!isRow) return made
  const delays = await delaysOf(at, layers, asked)
  const lead = delays.indexOf(asked.before === undefined ? Math.min(...delays) : Math.max(...delays))
  const [layer, { id: move }] = made[lead]!
  return made.map(([row, { at: _at, with: _with, after: _after, before: _before, plus: _plus, ...own }], index) =>
    index === lead
      ? made[lead]!
      : [row, { ...own, with: { layer, move }, plus: tidy(delays[index]! - delays[lead]!) } as doom.Move],
  )
}
