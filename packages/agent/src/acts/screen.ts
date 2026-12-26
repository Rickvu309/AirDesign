import type { Hex, NodeId } from "@airdesign/doom"

import {
  clamp,
  inColumn,
  type Laid,
  middle,
  type Place,
  type Played,
  settle,
  type Shift,
  standing,
  tidy,
} from "./act.js"

type Menu = { readonly target: NodeId; readonly from: NodeId }
type Switch = { readonly target: NodeId; readonly knob: NodeId; readonly fill: Hex }
type Row = {
  readonly target: NodeId
  readonly below?: readonly NodeId[] | undefined
  readonly holder?: NodeId | undefined
}
type Scroll = { readonly target: NodeId; readonly path: readonly NodeId[] }

const aboveDropped = 0.02

export function open(laid: Laid, { target, from }: Menu): Played {
  const [box, button] = [laid.place(target), middle(laid.place(from))]
  const under = middle(box).y > button.y
  const pivot = [tidy(clamp((button.x - box.x) / box.w)), under ? 0 : 1] as const
  const aside = under ? -1 : 1
  const comes = { scale: 0.92, opacity: 0, y: 10 * aside }
  const child = { opacity: 0, y: 8 * aside }
  const dropped = laid.beside(target).some((each) => laid.own(each).lift > 0)
  return {
    lands: {
      layer: target,
      at: 0,
      move: { for: 0.7, feel: settle, pivot, from: comes, ...(dropped ? { to: { lift: aboveDropped } } : {}) },
    },
    beside:
      laid.kids(target).length === 0
        ? []
        : [{ layer: target, at: 0.05, move: { for: 0.7, feel: settle, by: "child", every: 0.05, from: child } }],
  }
}

export function close(laid: Laid, { target }: { readonly target: NodeId }): Played {
  const goes = { opacity: 0, scale: tidy(laid.own(target).scale * 0.96) }
  return { lands: { layer: target, at: 0, move: { for: 0.25, feel: "snappy", to: goes } }, beside: [] }
}

export function toggle(laid: Laid, { target, knob, fill }: Switch): Played {
  const [track, now] = [middle(laid.place(target)), middle(laid.place(knob))]
  const { x } = laid.toward(knob, { x: 2 * track.x - now.x, y: 2 * track.y - now.y })
  return {
    lands: { layer: knob, at: 0, move: { for: 0.4, feel: "bouncy", to: { x: tidy(x) } } },
    beside: [{ layer: target, at: 0, move: { for: 0.25, feel: "snappy", to: { fill } } }],
  }
}

function stepOf(own: Place, rows: readonly Place[]): number {
  const under = rows.filter(({ y }) => y > own.y).toSorted((one, other) => one.y - other.y)[0]
  if (under !== undefined) return under.y - own.y
  const over = rows.filter(({ y }) => y < own.y).toSorted((one, other) => other.y - one.y)[0]
  return own.h + (over === undefined ? 0 : Math.max(0, own.y - over.y - over.h))
}

const beneath = (one: Place, other: Place) => one.x < other.x + other.w && other.x < one.x + one.w

export function add(laid: Laid, { target, below, holder }: Row): Played {
  const own = laid.rest(target)
  const listed = laid.framed(target) ? beneath : inColumn
  const rows = laid.beside(target).filter((each) => listed(own, laid.rest(each)))
  const under = below ?? rows.filter((each) => standing(laid, each).y > standing(laid, target).y)
  const step = stepOf(own, (below ?? rows).map(laid.rest))
  const moves = { for: 0.55, feel: settle }
  const shifts = under.map((layer, index): Shift => ({
    layer,
    at: Math.min(0.1, index * 0.035),
    field: "y",
    by: step,
    move: moves,
  }))
  const grows = (layer: NodeId): Shift => {
    const pivot = laid.pivot(layer) ?? ([0.5, 0] as const)
    return { layer, at: 0, field: "h", by: step, move: { ...moves, pivot, pin: [0, 0] } }
  }
  return {
    lands: { layer: target, at: 0.15, move: { for: 0.5, feel: settle, from: { opacity: 0, scale: 0.94 } } },
    beside: [],
    shifts: [...(holder === undefined ? [] : [grows(holder)]), ...shifts],
  }
}

export function scroll(laid: Laid, { target, path }: Scroll): Played {
  const { h } = laid.rest(target)
  const end = Math.max(...laid.kids(target).map((kid) => laid.rest(kid).y + laid.rest(kid).h))
  const inside = path.reduce((sum, layer) => sum + laid.rest(layer).y, 0) + laid.rest(path[0]!).h / 2
  const deep = tidy(clamp(inside - h / 2, 0, Math.max(0, end - h)))
  const long = tidy(clamp(0.7 + (Math.abs(deep - laid.own(target).scroll) / h) * 0.6, 0.8, 1.8))
  return { lands: { layer: target, at: 0, move: { for: long, feel: "soft", to: { scroll: deep } } }, beside: [] }
}
