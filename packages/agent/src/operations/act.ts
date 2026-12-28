import * as doom from "@airdesign/doom"

import { type Laid, type Moved, type Played, type Point, type Shift, tidy } from "../acts/act.js"
import { type Shot, shotOf } from "../acts/laid.js"
import { drag, press, tap } from "../acts/pointer.js"
import { add, close, open, scroll, toggle } from "../acts/screen.js"
import { answer, type } from "../acts/words.js"
import { layerBeside, motionOf } from "../film-marks.js"
import { layerIn, movedFrom, nextMoveId, writeMotion } from "../film-moves.js"
import { type Fields, listed, only, wrongIn } from "../film-photos.js"
import { defineOperation, type OperationContext } from "../operation.js"

type Asked = {
  readonly view: doom.Doom
  readonly target: doom.NodeId
  readonly laid: Laid
  readonly layer: (field: string) => doom.NodeId
  readonly maybe: (field: string) => doom.NodeId | undefined
  readonly many: (field: string) => readonly doom.NodeId[] | undefined
  readonly number: (field: string, usual: number) => number
  readonly given: Fields
  readonly wrong: (field: string, note: string) => never
}
type Act = { readonly takes: readonly string[]; readonly play: (asked: Asked) => Played }

const mostMoves = 32
const noHand = "Played without a hand. To show who does it, give pointer: an arrow, or a round layer for a finger."
const mostBeats = 256
const starts = ["at", "with", "after", "plus"] as const

function goalOf({ given, layer, wrong }: Asked): doom.NodeId | Point {
  if (!Array.isArray(given.to)) return layer("to")
  const [x, y] = given.to as readonly unknown[]
  return typeof x === "number" && typeof y === "number"
    ? { x, y }
    : wrong("to", "Give the layer it goes to, or a point of the shot such as [960, 540].")
}

function pathTo(view: doom.Doom, layer: doom.NodeId): readonly doom.NodeId[] {
  const above = doom.parentOf(view.nodes.get(layer))?.id
  return above === undefined ? [layer] : [...pathTo(view, above), layer]
}

const worded = ({ laid, target, wrong }: Asked) =>
  laid.text(target).trim() === "" ? wrong("target", "Give a text layer that already holds all its words.") : target

const acts: Readonly<Record<string, Act>> = {
  press: {
    takes: ["pointer", "selects"],
    play: ({ laid, target, maybe, many }) =>
      press(laid, { target, pointer: maybe("pointer"), selects: many("selects") ?? [] }),
  },
  tap: { takes: ["pointer"], play: ({ laid, target, maybe }) => tap(laid, { target, pointer: maybe("pointer") }) },
  drag: {
    takes: ["pointer", "to", "carry", "over", "selects"],
    play: (asked) => {
      const { laid, target, maybe, many, wrong } = asked
      const [carry, selects] = [many("carry") ?? [], many("selects") ?? []]
      const pointer = maybe("pointer")
      const played = drag(laid, { target, pointer, to: goalOf(asked), over: many("over"), carry, selects })
      if (played.hidden !== undefined)
        wrong(
          "target",
          `${target} would lie behind or outside ${played.hidden}. Put it straight into the shot, on top, then drag it.`,
        )
      return played
    },
  },
  type: {
    takes: ["hint", "rate"],
    play: (asked) => {
      const played = type(asked.laid, {
        target: worded(asked),
        hint: asked.maybe("hint"),
        rate: asked.number("rate", 16),
      })
      if (played.lands.move.for! > mostBeats)
        asked.wrong("rate", "This takes too long. Raise rate, or type fewer words.")
      return played
    },
  },
  answer: {
    takes: ["every"],
    play: (asked) => answer(asked.laid, { target: worded(asked), every: asked.number("every", 0.055) }),
  },
  open: { takes: ["from"], play: ({ laid, target, layer }) => open(laid, { target, from: layer("from") }) },
  close: { takes: [], play: ({ laid, target }) => close(laid, { target }) },
  toggle: {
    takes: ["knob", "fill"],
    play: ({ laid, target, maybe, given, wrong }) => {
      const knob = maybe("knob") ?? laid.kids(target).at(-1)
      const fill = typeof given.fill === "string" ? (doom.namedColor(given.fill) ?? given.fill) : undefined
      if (knob === undefined) return wrong("knob", "Give the round part that moves, or put it in the switch.")
      if (fill === undefined) return wrong("fill", "Give the color of the switch once it has moved.")
      return toggle(laid, { target, knob, fill: fill as doom.Hex })
    },
  },
  add: {
    takes: ["below", "holder"],
    play: ({ laid, target, many, maybe, wrong }) => {
      const holder = maybe("holder")
      if (holder !== undefined && laid.rest(holder).h <= laid.rest(target).h)
        wrong("holder", "Give the list that holds the row. This one is no taller than the row.")
      return add(laid, { target, below: many("below"), holder })
    },
  },
  scroll: {
    takes: ["to"],
    play: ({ view, laid, target, layer, wrong }) => {
      const path = pathTo(view, layer("to"))
      const inside = path.slice(path.indexOf(target) + 1)
      if (!path.includes(target) || inside.length === 0) return wrong("to", `Give a layer inside ${target}.`)
      return scroll(laid, { target, path: inside.toReversed() })
    },
  },
}

const touches = ({ from, to, steps = [], by, part }: doom.Move, field: Shift["field"]) => {
  const poses = [from, to, ...steps]
  const own = (by ?? part) === undefined && poses.every((pose) => (pose?.on ?? pose?.as) === undefined)
  return own && poses.some((pose) => pose?.[field] !== undefined)
}

const endOf = ({ to, steps = [] }: doom.Move, field: Shift["field"]) =>
  steps.findLast((step) => step[field] !== undefined)?.[field] ?? to?.[field]

function makesRoom(
  shot: Shot,
  moves: readonly doom.Move[],
  shift: Shift & { readonly rest: number; readonly beat: number },
) {
  const { layer, field, by, move, rest, beat } = shift
  const less = (value: number) => tidy(field === "h" ? Math.max(0, value - by) : value - by)
  const own = shot.ordered(layer, beat).filter((each) => touches(each.move, field))
  const earlier = own.filter(({ begun }) => begun).map((each) => each.move)
  const next = own.find(({ begun }) => !begun)?.move
  const [first] = earlier
  const last = earlier.findLast(({ back }) => back !== true)
  const until = (last === undefined ? next?.from?.[field] : endOf(last, field)) ?? rest

  const shifted = (each: doom.Move): doom.Move => {
    const { from, to, steps } = each
    if (steps !== undefined) {
      const lower = steps.map((step) => (step[field] === undefined ? step : { ...step, [field]: less(step[field]) }))
      if (each !== first) return { ...each, steps: lower }
      const starts = steps.find(({ at }) => at === 0)
      if (starts === undefined) return { ...each, steps: [{ at: 0, [field]: less(rest) }, ...lower] }
      return { ...each, steps: lower.map((step) => (step.at === 0 ? { [field]: less(rest), ...step } : step)) }
    }
    const begins = from?.[field] ?? (each === first ? rest : undefined)
    const starts = begins === undefined ? from : { ...from, [field]: less(begins) }
    return {
      ...each,
      ...(starts === undefined ? {} : { from: starts }),
      to: { ...to, [field]: less(to?.[field] ?? rest) },
    }
  }
  const joined = (each: doom.Move): doom.Move => {
    if (each !== next || last !== undefined || each.back === true || each.from?.[field] === undefined) return each
    const { [field]: _, ...from } = each.from
    const { from: __, ...others } = each
    const to = { ...each.to, [field]: each.to?.[field] ?? rest }
    return Object.keys(from).length === 0 ? { ...others, to } : { ...others, from, to }
  }
  const goes =
    first === undefined ? { from: { [field]: less(until) }, to: { [field]: until } } : { to: { [field]: until } }
  const moved: Moved = { layer, at: shift.at, move: { ...move, ...goes } }
  return { layer, kept: moves.map((each) => (earlier.includes(each) ? shifted(each) : joined(each))), moved }
}

function tied(at: OperationContext, { lands, beside }: Pick<Played, "lands" | "beside">, start: Fields) {
  const [first, ...rest] = [lands, ...beside].toSorted((one, other) => one.at - other.at) as [Moved, ...Moved[]]
  const made = new Map<doom.NodeId, doom.Move[]>()
  const idOf = (layer: doom.NodeId) => nextMoveId(at, layer) + (made.get(layer)?.length ?? 0)
  const keep = ({ layer, move }: Moved, when: Fields) => {
    const id = idOf(layer)
    made.set(layer, [...(made.get(layer) ?? []), { ...move, ...when, id } as doom.Move])
    return { layer, move: id }
  }
  const head = keep(first, movedFrom(at, start, { layer: first.layer, move: idOf(first.layer) }))
  const handles = new Map([[first, head]])
  for (const each of rest) {
    const plus = tidy(each.at - first.at)
    handles.set(each, keep(each, { with: head, ...(plus === 0 ? {} : { plus }) }))
  }
  return { made, handles: [...handles.values()], lands: handles.get(lands)! }
}

const parts = ["pointer", "to", "carry", "over", "selects", "hint", "from", "knob", "below", "holder"] as const

export const act = defineOperation({
  name: "act",
  fields: [
    "do",
    "target",
    ...starts,
    "pointer",
    "to",
    "carry",
    "over",
    "selects",
    "hint",
    "rate",
    "every",
    "from",
    "knob",
    "fill",
    "below",
    "holder",
  ],
  writes: true,
  product: "motion",
  guide: "film-moves",
  example: 'act({ do: "close", target: get({ target: slide }).children[0], at: 1 })',
  run: async (at, { do: what, target: asked, ...given }) => {
    const wrong = wrongIn(at)
    const held = typeof what === "string" && Object.hasOwn(acts, what) ? acts[what] : undefined
    if (held === undefined) return wrong("do", `Give ${listed(Object.keys(acts))}.`)
    only(at, given, [...starts, ...held.takes], `act({ do: ${JSON.stringify(what)} })`)
    const target = layerIn(at, asked)
    const fields: Fields = given
    const layerOf = (field: string, value: unknown) => layerBeside(at, field, value, target)
    const maybe = (field: string) => (fields[field] === undefined ? undefined : layerOf(field, fields[field]))
    const many = (field: string) =>
      fields[field] === undefined ? undefined : [fields[field]].flat().map((each) => layerOf(field, each))
    const pointer = maybe("pointer")
    for (const field of parts) {
      if (field === "to" && Array.isArray(fields.to)) continue
      const named = many(field) ?? []
      if (named.includes(target)) wrong(field, `${target} is the target. Give another layer.`)
      if (field !== "pointer" && pointer !== undefined && named.includes(pointer))
        wrong(field, `${pointer} is the pointer. Give another layer.`)
    }
    const start = Object.fromEntries(Object.entries(given).filter(([name]) => starts.some((each) => each === name)))
    const motions = (layer: doom.NodeId) => motionOf(at.view, layer)
    const waits = movedFrom(at, start, { layer: target, move: nextMoveId(at, target) }) as doom.Move
    const shot = await shotOf(at, doom.slideOf(at.view, target)!)
    const beat = shot.startOf(target, waits)
    const laid = shot.at(beat)
    const played = held.play({
      view: at.view,
      target,
      given,
      wrong,
      maybe,
      laid,
      many,
      layer: (field) => maybe(field) ?? wrong(field, `act({ do: ${JSON.stringify(what)} }) needs ${field}, a layer.`),
      number: (field, usual) => {
        const value = fields[field] ?? usual
        return typeof value === "number" && value > 0 ? value : wrong(field, "Give a number above 0.")
      },
    })
    const room = (played.shifts ?? []).map((shift) => {
      const rest = shift.field === "h" ? laid.rest(shift.layer).h : 0
      return makesRoom(shot, motions(shift.layer).moves, { ...shift, rest, beat: beat + shift.at })
    })
    const kept = new Map(room.map((each) => [each.layer, each.kept]))
    const beside = [...played.beside, ...room.map(({ moved }) => moved)]
    const { made, handles, lands } = tied(at, { lands: played.lands, beside }, start)
    for (const [layer, moves] of made)
      if (motions(layer).moves.length + moves.length > mostMoves)
        wrong(
          layer === pointer ? "pointer" : "target",
          `${layer} would have more than ${String(mostMoves)} moves. ${layer === pointer ? "Go on with a second pointer." : "Go on in a new shot."}`,
        )
    await writeMotion(
      at,
      [...made].map(([layer, moves]) => {
        const motion = motions(layer)
        return [layer, { ...motion, moves: [...(kept.get(layer) ?? motion.moves), ...moves] }]
      }),
    )
    const handless = pointer === undefined && held.takes.includes("pointer")
    return { ...lands, moves: handles, ...(handless ? { note: noHand } : {}) }
  },
})
