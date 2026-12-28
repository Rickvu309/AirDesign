import * as doom from "@airdesign/doom"

import { lengthIn, readsIn, spanOf } from "./acts/when.js"
import { layerBeside, markOf, motionOf } from "./film-marks.js"
import { movedFrom, namesPlace, nextMoveId, startOf, starts } from "./film-moves.js"
import { type Fields, only, wrongIn } from "./film-photos.js"
import { type Spot, spotsOf, turned } from "./film-spots.js"
import type { OperationContext } from "./operation.js"

type Pose = NonNullable<doom.Move["from"]>
type Made = readonly [doom.NodeId, doom.Move]

const leaving = { share: 0.7, least: 0.3 } as const
const golden = 0.618_034
const gone = 0.05
const marks = ["after", "with", "before"] as const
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

type Flat = Pick<Spot, "middle" | "wide" | "high"> & { readonly tilt: number }

function apart(layer: Flat, window: Flat): boolean {
  const { x, y } = turned({ x: layer.middle.x - window.middle.x, y: layer.middle.y - window.middle.y }, -window.tilt)
  const way = ((layer.tilt - window.tilt) * Math.PI) / 180
  const [cos, sin] = [Math.abs(Math.cos(way)), Math.abs(Math.sin(way))]
  const [wide, high] = [layer.wide * cos + layer.high * sin, layer.wide * sin + layer.high * cos]
  return Math.abs(x) >= (wide + window.wide) / 2 || Math.abs(y) >= (high + window.high) / 2
}

async function liesOutside(at: OperationContext, layer: doom.NodeId, { x = 0, y = 0, on }: Pose) {
  const frames: doom.NodeId[] = []
  for (let up = doom.parentOf(at.view.nodes.get(layer)); up != null; up = doom.parentOf(at.view.nodes.get(up.id)))
    if (doom.propOf(at.view.nodes.get(up.id), "clip") === true) frames.push(up.id)
  const [spot, goal, ...rest] = await spotsOf(at, [layer, on ?? layer, ...frames])
  const flat = (each: Spot, id: doom.NodeId): Flat => ({
    ...each,
    tilt: each.turn + (doom.propOf(at.view.nodes.get(id), "box")?.rotation ?? 0),
  })
  const way = turned({ x, y }, spot!.turn)
  const there = { ...flat(spot!, layer), middle: { x: goal!.middle.x + way.x, y: goal!.middle.y + way.y } }
  const { w, h } = doom.deckOf(at.view).size
  const picture = { middle: { x: w / 2, y: h / 2 }, wide: w, high: h, tilt: 0 }
  return [picture, ...rest.map((each, index) => flat(each, frames[index]!))].some((window) => apart(there, window))
}

const hides = ({
  opacity = 1,
  scale = 1,
  scaleX = 1,
  scaleY = 1,
  reveal = 1,
  typed = 1,
  w = 1,
  h = 1,
  mask,
  as,
}: Pose) => mask === true || as !== undefined || Math.min(opacity, scale, scaleX, scaleY, reveal, typed, w, h) <= gone

async function wayOut(at: OperationContext, layer: doom.NodeId, { leave, ...asked }: Fields): Promise<Fields> {
  only(at, asked, [...starts, "plus", "for", "feel", "every", "order", "near"], "A layer that leaves")
  const start = startOf(at, "leave", leave, asked)
  const reads = readsIn(at.view)
  const here = doom.slideOf(at.view, layer)
  const { at: beat = 0, plus = 0 } = start as doom.Move
  const waits = marks.find((name) => asked[name] !== undefined)
  const mark = waits && markOf(at, waits, asked[waits], { layer })
  const probe = { id: 0, for: 0, plus, ...(waits === undefined ? { at: beat } : { [waits]: mark }) } as doom.Move
  const leaves = spanOf(reads, layer, probe).start
  const comes = motionOf(at.view, layer).moves.flatMap((move) => {
    const span = spanOf(reads, layer, move)
    const { from } = move
    const isHere = from !== undefined && (from.as === undefined || doom.slideOf(at.view, from.as) === here)
    return isHere && span.start < leaves ? [{ move, from, ...span }] : []
  })
  const entrances = []
  for (const each of comes) if (hides(each.from) || (await liesOutside(at, layer, each.from))) entrances.push(each)
  const latest = entrances.toSorted((one, other) => one.start - other.start).at(-1)
  const whole = entrances.findLast(
    ({ move, start: one, end }) => (move.by ?? move.part) === undefined && end >= latest!.start && one <= latest!.end,
  )
  const last = whole ?? latest
  if (last === undefined)
    return wrongIn(at)(
      "leave",
      `${layer} does not come in before it is to leave, so there is no way back out. Say where it goes with to.`,
    )
  const beside = comes.filter(({ move, start: one, end }) => !move.part && one <= last.end && end >= last.start)
  const {
    count: _count,
    text: _text,
    stay: _stay,
    typed,
    ...pose
  }: Pose = Object.assign({}, ...beside.map(({ from }) => from), last.from)
  const { by, part, side, pivot, pin, bend, out, every, order, near } = last.move
  const kept = { by, part, side, pivot, pin, out, every, order, near, bend: bend && -bend }
  const long = last.move.for ?? 1
  return {
    ...Object.fromEntries(Object.entries(kept).filter(([, value]) => value !== undefined)),
    ...(long === 0
      ? { for: 0, ...(asked.for === undefined ? { feel: "cut" } : { feel: "guided" }) }
      : { for: tidy(Math.max(Math.min(long, leaving.least), long * leaving.share)), feel: "guided" }),
    ...asked,
    ...start,
    to: typed === undefined ? pose : { ...pose, opacity: 0 },
  }
}

export async function madeMoves(
  at: OperationContext,
  layers: readonly doom.NodeId[],
  asked: Fields,
): Promise<readonly Made[]> {
  const spots = namesPlace(asked) ? await spotsOf(at, layers) : []
  const { every, order: _order, near: _near, ...alike } = asked
  const isRow = layers.length > 1 && every !== undefined && asked.by === undefined
  const said = isRow || (asked.show ?? asked.hide) !== undefined ? alike : asked
  if (isRow && new Set(layers.map((layer) => doom.slideOf(at.view, layer))).size > 1)
    wrongIn(at)("targets", "every goes through the layers of one shot. Send one animate for each shot.")
  const made: Made[] = []
  for (const [index, layer] of layers.entries()) {
    const id = nextMoveId(at, layer)
    const own = said.leave === undefined ? said : await wayOut(at, layer, said)
    made.push([layer, { ...movedFrom(at, own, { layer, move: id, spot: spots[index] }), id } as doom.Move])
  }
  if (!isRow) return made
  const delays = await delaysOf(at, layers, asked)
  const ends = delays.map((delay, index) => delay + lengthIn(at.view, ...made[index]!))
  const lead = asked.before === undefined ? delays.indexOf(0) : ends.indexOf(Math.max(...ends))
  const [layer, { id: move }] = made[lead]!
  return made.map(([row, { at: _at, with: _with, after: _after, before: _before, plus: _plus, ...own }], index) =>
    index === lead
      ? made[lead]!
      : [row, { ...own, with: { layer, move }, plus: tidy(delays[index]! - delays[lead]!) } as doom.Move],
  )
}
