import type { NodeId } from "@airdesign/doom"

import { clamp, far, inColumn, inLine, type Laid, middle, type Moved, type Place, type Played } from "./act.js"
import { type Point, settle, standing, tidy } from "./act.js"

type Aim = { readonly pointer: NodeId | undefined; readonly target: NodeId; readonly selects?: readonly NodeId[] }
type Drag = Aim & {
  readonly to: NodeId | Point
  readonly carry: readonly NodeId[]
  readonly over?: readonly NodeId[] | undefined
}

const tip = [0, 0] as const
const onButton = { x: 0.32, y: 0.24 }
const onCard = { x: 0.36, y: 0.14 }
const dip = 0.1
const rests = 0.12
const onTop = 0.01
const handOnTop = 3 * onTop
const [pressed, tapped] = [0.955, 0.965] as const
const grips = { feel: "snappy", pivot: tip } as const
const down = { for: dip, feel: "snappy", back: true } as const

const reach = ({ size }: Laid, from: Point, to: Point) => tidy(clamp(0.55 + (far(from, to) / size.w) * 2.1, 0.6, 1.5))

type Hand = Aim & { readonly pointer: NodeId }

function meet(laid: Laid, { pointer, target }: Hand, aside: Point) {
  const [there, hand] = [laid.place(target), laid.place(pointer)]
  const centre = middle(there)
  const point = { x: centre.x + there.w * aside.x + hand.w / 2, y: centre.y + there.h * aside.y + hand.h / 2 }
  const [goal, base] = [laid.toward(pointer, point), laid.toward(pointer, centre)]
  const to = { on: target, x: tidy(goal.x - base.x), y: tidy(goal.y - base.y), lift: handOnTop }
  return { point, to }
}

function arrive(laid: Laid, aim: Hand, aside: Point) {
  const long = reach(laid, middle(laid.place(aim.pointer)), meet(laid, aim, aside).point)
  const there = laid.later(long + rests)
  return { long, there, ...meet(there, aim, aside) }
}

const wakes = (there: Laid, pointer: NodeId, long: number): readonly Moved[] =>
  there.own(pointer).opacity > 0
    ? []
    : [
        {
          layer: pointer,
          at: tidy(Math.max(0, long + rests - there.since(pointer))),
          move: { for: 0, feel: "cut", to: { opacity: 1, scale: 1 } },
        },
      ]

const appears =
  (at: number) =>
  (layer: NodeId): Moved => ({ layer, at, move: { for: 0, feel: "cut", from: { opacity: 0 } } })

const gives = (laid: Laid, target: NodeId, by: number) => ({ scale: tidy(laid.own(target).scale * by) })
const itself = { press: "own" } as const
const alone = (laid: Laid, { target, selects = [] }: Aim, by: number): Played => ({
  lands: { layer: target, at: 0, move: { ...down, ...itself, to: gives(laid, target, by) } },
  beside: selects.map(appears(dip)),
})

export function press(laid: Laid, aim: Aim): Played {
  const { pointer, target, selects = [] } = aim
  if (pointer === undefined) return alone(laid, aim, pressed)
  const { long, there, to } = arrive(laid, { pointer, target }, onButton)
  const at = long + rests
  return {
    lands: { layer: target, at, move: { ...down, to: gives(there, target, pressed) } },
    beside: [
      ...wakes(there, pointer, long),
      { layer: pointer, at: 0, move: { for: long, feel: "soft", pivot: tip, to } },
      { layer: pointer, at, move: { ...down, pivot: tip, press: true, to: { scale: 0.84 } } },
      ...selects.map(appears(at + dip)),
    ],
  }
}

export function tap(laid: Laid, aim: Aim): Played {
  const { pointer, target } = aim
  if (pointer === undefined) return alone(laid, aim, tapped)
  const { w, h } = laid.place(target)
  const on = { on: target, x: tidy(w * 0.06), y: tidy(h * 0.08) }
  const unseen = laid.unmoved(pointer) ? { from: { opacity: 0 } } : {}
  return {
    lands: { layer: target, at: 0.2, move: { ...down, to: gives(laid, target, tapped) } },
    beside: [
      {
        layer: pointer,
        at: 0,
        move: { for: 0, feel: "cut", ...unseen, to: { ...on, opacity: 0, scale: 1.5, lift: handOnTop } },
      },
      { layer: pointer, at: 0, move: { for: 0.2, feel: "snappy", press: true, to: { opacity: 1, scale: 1 } } },
      { layer: pointer, at: 0.4, move: { for: 0.3, feel: "soft", to: { opacity: 0, scale: 1.35 } } },
    ],
  }
}

type Axis = { readonly at: "x" | "y"; readonly long: "w" | "h"; readonly same: (one: Place, other: Place) => boolean }
const column: Axis = { at: "y", long: "h", same: inColumn }
const line: Axis = { at: "x", long: "w", same: inLine }

function passing(laid: Laid, { pointer, target, to, carry, over, selects = [] }: Drag) {
  const own = standing(laid, target)
  const named = over ?? []
  const lined = ({ same }: Axis) => named.length > 0 && named.every((each) => same(own, standing(laid, each)))
  const loose = { axis: [column, line].find(lined) ?? column, rows: named, slot: undefined }
  if (typeof to !== "string") return loose
  const slot = laid.beside(target).includes(to) ? standing(laid, to) : undefined
  const axis = slot && [column, line].find(({ same }) => same(own, slot))
  if (slot === undefined || axis === undefined) return loose
  const { at } = axis
  const [least, most] = [Math.min(own[at], slot[at]), Math.max(own[at], slot[at])]
  const rows = laid.beside(target).filter((each) => {
    const place = standing(laid, each)
    return (
      ![pointer, ...carry, ...selects].includes(each) &&
      !laid.hollow(each) &&
      axis.same(own, place) &&
      place[at] >= least &&
      place[at] <= most
    )
  })
  return { axis, rows: over ?? rows, slot: over?.length === 0 ? undefined : slot }
}

export function drag(before: Laid, asked: Drag): Played {
  const { pointer, target, to, selects = [] } = asked
  const hand = pointer === undefined ? undefined : arrive(before, { pointer, target }, onCard)
  const laid = hand?.there ?? before
  const carried = [...new Set([...asked.carry, ...selects])].filter((each) => !laid.within(each, target))
  const [start, own, place] = [middle(laid.place(target)), laid.own(target), standing(laid, target)]
  const { axis, rows, slot } = passing(laid, asked)
  const { at: along, long: size } = axis
  const ahead = slot === undefined ? undefined : slot[along] > place[along]
  const slides = slot && (ahead === true ? slot[along] + slot[size] - place[size] : slot[along]) - place[along]
  const end =
    slides === undefined
      ? typeof to === "string"
        ? middle(laid.place(to))
        : to
      : laid.goes(target, { x: own.x, y: own.y, [along]: own[along] + slides })
  const lift = hand === undefined ? 0 : hand.long + rests
  const go = lift + 0.2
  const goes = tidy(clamp(0.7 + reach(laid, start, end) * 0.6, 1, 1.6))
  const land = go + goes
  const beyond = ({ x, y }: Point) => ({ x: x + end.x - start.x, y: y + end.y - start.y })

  const travels = (layer: NodeId, from: Point): readonly [Moved, ...Moved[]] => {
    const turn = layer === pointer ? { pivot: tip } : {}
    const goal = laid.toward(layer, beyond(from))
    const was = laid.toward(layer, from)
    const all = { x: tidy(goal.x), y: tidy(goal.y) }
    const still = (name: "x" | "y") => Math.abs(goal[name] - was[name]) < 0.01
    if (still("x") || still("y")) return [{ layer, at: go, move: { for: goes, feel: "guided", ...turn, to: all } }]
    return [
      { layer, at: go, move: { for: goes, feel: "guided", ...turn, to: { y: all.y } } },
      { layer, at: go, move: { for: goes, feel: "heavy", ...turn, to: { x: all.x } } },
    ]
  }

  const forward = ahead ?? end[along] > start[along]
  const row = rows.map((layer) => ({ layer, place: standing(laid, layer) }))
  const gaps = row.map((each) =>
    forward ? each.place[along] - place[along] - place[size] : place[along] - each.place[along] - each.place[size],
  )
  const room = place[size] + Math.max(0, Math.min(...gaps))
  const whole = Math.max(1, ...row.map((each) => Math.abs(each.place[along] - place[along])))
  const makesRoom = row.map((each): Moved => {
    const passed = Math.abs(each.place[along] - place[along]) / whole
    const goal = tidy(laid.own(each.layer)[along] + (forward ? -room : room))
    const at = go + goes * clamp(0.28 + passed * 0.34, 0.2, 0.8)
    return { layer: each.layer, at, move: { for: 0.45, feel: settle, to: { [along]: goal } } }
  })
  const held = (layer: NodeId, { long, to, point }: NonNullable<typeof hand>): readonly (readonly Moved[])[] => [
    [
      ...wakes(laid, layer, long),
      { layer, at: 0, move: { for: long, feel: "soft", pivot: tip, to } },
      { layer, at: lift, move: { for: dip, ...grips, press: true, to: { scale: 0.86, lift: high + 1 } } },
    ],
    travels(layer, point),
    [{ layer, at: land + 0.1, move: { for: dip, ...grips, sound: "click", to: { scale: 1, lift: handOnTop } } }],
  ]
  const { w, h } = laid.place(target)
  const lies = { ...beyond(laid.place(target)), w, h }
  const hidden = laid.hides(target, lies, [...(pointer === undefined ? [] : [pointer]), ...carried, ...rows])
  const stays = hidden === undefined ? 0 : onTop
  const high = Math.round(clamp(Math.min(w, h) * 0.15, 3, 30))
  const tilt = rows.length === 0 ? [{}, {}] : [{ rotate: 1.4 }, { rotate: 0 }]
  const [lands, ...rest] = travels(target, start)
  const pressing = pointer === undefined ? itself : {}
  const [comes = [], follows = [], lets = []] = pointer === undefined || hand === undefined ? [] : held(pointer, hand)
  const snaps = { for: 0.2, feel: "snappy" } as const
  return {
    lands,
    hidden: hidden?.beside === false ? hidden.by : undefined,
    beside: [
      ...comes,
      ...selects.map(appears(lift + dip)),
      {
        layer: target,
        at: lift,
        move: { ...snaps, ...pressing, to: { scale: tidy(own.scale * 1.035), lift: high, ...tilt[0] } },
      },
      ...carried.map((layer): Moved => ({ layer, at: lift, move: { ...snaps, to: { lift: high } } })),
      ...rest,
      ...follows,
      ...carried.flatMap((layer) => travels(layer, middle(laid.place(layer)))),
      ...makesRoom,
      {
        layer: target,
        at: land,
        move: { for: 0.3, feel: "snappy", to: { scale: own.scale, lift: stays, ...tilt[1] } },
      },
      ...carried.map((layer): Moved => ({ layer, at: land, move: { ...snaps, to: { lift: stays } } })),
      ...lets,
    ],
  }
}
