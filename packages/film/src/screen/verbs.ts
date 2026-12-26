import { bump, span } from "../leap/beats.js"
import { clamp, dice, mix, radians, smooth } from "../pose/numbers.js"
import type { Items } from "./items.js"
import type { Box } from "./pieces.js"
import { middleOf, type Times } from "./plan.js"

export const verbs = ["stand", "tear", "pull", "sort", "pour"] as const
export type Verb = (typeof verbs)[number]

export type Moved = {
  readonly shift: readonly [x: number, y: number]
  readonly lift: number
  readonly yaw: number
  readonly curl: readonly [top: number, bottom: number]
  readonly tips: readonly [top: number, bottom: number]
  readonly slide: number
  readonly tip: number
}
export type Held = { readonly x: number; readonly y: number; readonly high: number; readonly shown: number }
export type Cord = { readonly points: readonly (readonly [x: number, y: number, high: number])[]; readonly fat: number }
export type Doing = {
  readonly turned?: Items
  readonly born?: (item: number) => number
  readonly moved: (item: number, beat: number) => Moved
  readonly held?: (beat: number) => Held
  readonly cord?: (beat: number) => Cord
}
export type Scene = { readonly items: Items; readonly press: Box; readonly times: Times; readonly unit: number }

const calm: Moved = { shift: [0, 0], lift: 0, yaw: 0, curl: [0, 0], tips: [0, 0], slide: 0, tip: 0 }
const wholly = 2
const tornOff = 1.32
const leastSwap = 0.4

function tearing({ items, times, unit }: Scene): Doing {
  const { arrives, falls, lands } = times
  const { all, rows } = items
  const tears = Math.max(1, rows.length - 1)
  const long = (falls + 0.4 - arrives) / tears
  const gaps = rows.slice(1).map((row, at) => row.y - rows[at]!.y - rows[at]!.height)
  const startOf = (gap: number) => arrives + (rows.length - 2 - gap) * long
  const tipOf = (gap: number, beat: number) =>
    beat >= startOf(gap) + long
      ? wholly
      : mix(-0.35, tornOff, span(beat, startOf(gap) + 0.2 * long, startOf(gap) + long))
  const curled = (gap: number, beat: number) =>
    gap < 0 || gap > rows.length - 2
      ? 0
      : smooth(span(beat, startOf(gap), startOf(gap) + 0.4 * long)) *
        (1 - 0.7 * smooth(span(beat, startOf(gap) + long, startOf(gap) + long + 1)))
  return {
    moved(item, beat) {
      const { row } = all[item]!
      const landing = 1 - smooth(span(beat, falls + 0.4, lands - 0.9))
      const wide = 30 * unit * landing
      const active = gaps.findIndex((_, gap) => beat >= startOf(gap) && beat < startOf(gap) + long)
      const closed = gaps.reduce((sum, gap, at) => {
        if (at >= row) return sum
        return sum + (beat >= startOf(at) + long ? wide : -gap)
      }, 0)
      const opens = active >= 0 && active < row
      return {
        ...calm,
        shift: [0, closed],
        curl: [84 * unit * landing * curled(row - 1, beat), 44 * unit * landing * curled(row, beat)],
        tips: [tipOf(row - 1, beat), tipOf(row, beat)],
        slide: opens ? gaps[active]! + wide : 0,
        tip: opens ? tipOf(active, beat) : 0,
      }
    },
    held(beat) {
      const gap = clamp(rows.length - 2 - Math.floor((beat - arrives) / long), 0, Math.max(0, rows.length - 2))
      const { x, width, y, height } = rows[gap]!
      const back = span(beat, startOf(gap), startOf(gap) + 0.2 * long)
      const along =
        back < 1
          ? mix(1.2, -0.1, smooth(back))
          : mix(-0.1, 1.2, span(beat, startOf(gap) + 0.2 * long, startOf(gap) + long))
      const shift = gaps.slice(0, gap).reduce((sum, each) => sum - each, 0)
      const shown = smooth(span(beat, arrives - 0.7, arrives - 0.1)) * (1 - smooth(span(beat, falls + 0.4, falls + 1)))
      return {
        x: x + along * width,
        y: y + height + shift,
        high: (16 + 60 * bump(back) + 120 * (1 - shown)) * unit,
        shown,
      }
    },
  }
}

function pulling({ items, times, unit }: Scene): Doing {
  const { arrives, falls, lands } = times
  const { all, rows } = items
  const starts = mix(arrives, falls, 0.45)
  const last = Math.max(1, rows.length - 1)
  const left = Math.min(...rows.map(({ x }) => x))
  const slack = (row: number, beat: number) => {
    const since = beat - mix(starts, falls + 0.3, row / last)
    if (since <= 0) return 1
    return Math.exp(-since * 4.5) * Math.cos(since * 13) * (1 - smooth(span(beat, lands - 1.1, lands - 0.7)))
  }
  const loose = (row: number) => 54 * unit * Math.sin(row * 1.7 + 0.7)
  const tug = (beat: number) => 130 * unit * smooth(span(beat, starts - 0.15, falls + 0.3))
  const head = (beat: number) => rows[0]!.y - 70 * unit - tug(beat)
  return {
    moved(item, beat) {
      const { row } = all[item]!
      const now = slack(row, beat)
      return {
        ...calm,
        shift: [loose(row) * now, 0],
        lift: 5 * unit * (1 - smooth(span(beat, falls, lands - 0.9))),
        yaw: 13 * radians * Math.cos(row * 1.7 + 0.7) * now,
      }
    },
    cord(beat) {
      const anchors = rows.map(
        ({ y, height }, row) => [left - 16 * unit + loose(row) * slack(row, beat), y + height / 2] as const,
      )
      const between = anchors.flatMap(([x, y], row) => {
        const next = anchors[row + 1]
        if (next === undefined) return [[x, y, 9 * unit] as const]
        const bows = 26 * unit * slack(row, beat) * Math.sin(row * 2.3)
        return [[x, y, 9 * unit] as const, [(x + next[0]) / 2 + bows, (y + next[1]) / 2, 6 * unit] as const]
      })
      const come = smooth(span(beat, arrives - 0.6, arrives + 0.4))
      return {
        points: [[left - 16 * unit, head(beat), 12 * unit], ...between],
        fat: 4.2 * unit * come * (1 - smooth(span(beat, falls + 0.3, lands - 0.9))),
      }
    },
    held(beat) {
      const shown = smooth(span(beat, arrives - 0.4, arrives + 0.3)) * (1 - smooth(span(beat, falls + 0.4, falls + 1)))
      return { x: left - 16 * unit, y: head(beat), high: (18 + 120 * (1 - shown)) * unit, shown }
    },
  }
}

type Step = { readonly slot: number; readonly pushed: number; readonly from: number }

export function shuffled(count: number): { readonly slots: readonly number[]; readonly steps: readonly Step[] } {
  const slots = Array.from({ length: count }, (_, at) => at).toSorted((a, b) => dice(a, 4) - dice(b, 4))
  for (const at of slots.keys()) {
    const next = (at + 1) % count
    if (slots[at] === at) [slots[at], slots[next]] = [slots[next]!, slots[at]!]
  }
  const now = [...slots]
  const steps: Step[] = []
  for (let slot = 0; slot < count; slot++) {
    const [from, pushed] = [now.indexOf(slot), now[slot]!]
    if (from === slot) continue
    steps.push({ slot, pushed, from })
    now[from] = pushed
    now[slot] = slot
  }
  return { slots, steps }
}

function sorting({ items, times, unit }: Scene): Doing {
  const { arrives, falls } = times
  const { all } = items
  const { slots, steps } = shuffled(all.length)
  const moves = all.map(() => [] as { readonly at: number; readonly from: number; readonly to: number }[])
  const first = arrives + 0.5
  const each = (falls + 0.6 - first) / Math.max(1, steps.length)
  for (const [at, { slot, pushed, from }] of steps.entries()) {
    moves[slot]!.push({ at, from, to: slot })
    moves[pushed]!.push({ at, from: slot, to: from })
  }
  const swaps = each >= leastSwap
  const flies = Math.max(0.5, Math.min(1.2, (falls + 0.6 - first) * 0.4))
  const leaves = (item: number) => mix(first, falls + 0.6 - flies, item / Math.max(1, all.length - 1))
  const apart = (slot: number, item: number) => {
    const [to, own] = [all[slot]!.box, all[item]!.box]
    return items.upright
      ? ([middleOf(to)[0] - middleOf(own)[0], to.y + to.height - own.y - own.height] as const)
      : ([to.x - own.x, middleOf(to)[1] - middleOf(own)[1]] as const)
  }
  return {
    moved(item, beat) {
      let place: readonly [number, number] = apart(slots.indexOf(item), item)
      if (!swaps) {
        const t = span(beat, leaves(item), leaves(item) + flies)
        const left = 1 - smooth(t)
        return { ...calm, shift: [place[0] * left, place[1] * left], lift: bump(t) * 60 * unit }
      }
      let lift = 0
      for (const { at, from, to } of moves[item]!) {
        const t = span(beat, first + at * each, first + (at + 1) * each)
        if (t <= 0) break
        const [a, b] = [apart(from, item), apart(to, item)]
        place = [mix(a[0], b[0], smooth(t)), mix(a[1], b[1], smooth(t))]
        lift = bump(t) * (to === item ? 90 : 36) * unit
      }
      return { ...calm, shift: place, lift }
    },
  }
}

function pouring({ items, press, times, unit }: Scene): Doing {
  const { press: pressed, arrives, falls } = times
  const { all } = items
  const [x, y] = middleOf(press)
  const last = Math.max(1, all.length - 1)
  const starts = mix(pressed, arrives, 0.5)
  const born = (item: number) => mix(starts, falls - 0.9, item / last)
  return {
    born,
    moved(item, beat) {
      const [toX, toY] = middleOf(all[item]!.box)
      const t = span(beat, born(item), born(item) + 1)
      const left = 1 - smooth(t)
      return {
        ...calm,
        shift: [(x - toX) * left, (y - toY) * left],
        lift: 190 * unit * bump(t),
        yaw: (item % 2 === 0 ? 70 : -55) * radians * left,
      }
    },
  }
}

const doings: Readonly<Record<Exclude<Verb, "stand">, (scene: Scene) => Doing>> = {
  tear: tearing,
  pull: pulling,
  sort: sorting,
  pour: pouring,
}

const across = ({ x, y, width, height }: Box): Box => ({ x: y, y: x, width: height, height: width })

function sideways(verb: "tear" | "pull", { items, ...scene }: Scene): Doing {
  const order = items.all.map(({ box }) => box.x)
  const columns = [...order.keys()].toSorted((a, b) => order[a]! - order[b]!)
  const turned = {
    ...items,
    all: items.all.map(({ box }, at) => ({ box: across(box), row: columns.indexOf(at) })),
    rows: columns.map((at) => across(items.all[at]!.box)),
  }
  const { moved, held, cord } = doings[verb]({ ...scene, items: turned })
  return {
    turned,
    moved,
    ...(held !== undefined && {
      held(beat) {
        const { x, y, ...rest } = held(beat)
        return { ...rest, x: y, y: x }
      },
    }),
    ...(cord !== undefined && {
      cord(beat) {
        const { points, fat } = cord(beat)
        return { points: points.map(([x, y, high]) => [y, x, high] as const), fat }
      },
    }),
  }
}

export function doingOf(verb: Verb, scene: Scene): Doing | null {
  const { all, rows } = scene.items
  if (verb === "stand" || all.length < 2) return null
  if (rows.length === 1 && (verb === "tear" || verb === "pull")) return sideways(verb, scene)
  return doings[verb](scene)
}
