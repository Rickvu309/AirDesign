import { halfFilm } from "../leap/plan.js"
import { mix } from "../pose/numbers.js"
import type { Box, Piece } from "./pieces.js"
import type { Items } from "./items.js"
import { around, holds, middleOf, type Stands, type Times, type View } from "./plan.js"
import type { Places } from "./read.js"
import type { Verb } from "./verbs.js"

export const opensFor = 0.3
const settles = 0.74

type Seen = (box: Box) => number

function townSeen(hero: Box, pieces: readonly Piece[], stands: Stands, seen: Seen, upright: boolean) {
  const all = [...stands.values()]
  const [first] = all
  if (first === undefined) {
    const letters = pieces.filter((piece) => holds(hero, piece)).map(middleOf)
    const mean = (which: 0 | 1) => letters.reduce((sum, at) => sum + at[which], 0) / Math.max(1, letters.length)
    const [x, y] = letters.length === 0 ? middleOf(hero) : [mean(0), mean(1)]
    return { x, y, high: 10, far: seen(hero) * (upright ? 0.95 : 0.6), az: -28, el: 20 }
  }
  const long = Math.max(...all.map((stand) => stand.long))
  const { x, y, width, height } = around(all.map(({ pivot }) => ({ x: pivot[0], y: pivot[1], width: 0, height: 0 })))
  const [middle, down] = [x + width / 2, y + height / 2]
  if (first.lean < 90)
    return { x: middle, y: down, high: long * 0.3, far: seen(hero) * (upright ? 1.02 : 0.85), az: -24, el: 21 }
  const far = seen({ x, y, width: Math.max(width, height) * 1.25, height: long * 1.36 })
  const rows = first.along === 0
  return { x: middle + (rows ? long * 0.1 : 0), y: down, high: long * 0.47, far, az: rows ? -56 : 24, el: 8 }
}

const lookings: Readonly<Record<Verb, { readonly az: number; readonly el: number; readonly near: number }>> = {
  stand: { az: -24, el: 21, near: 0.85 },
  tear: { az: -30, el: 31, near: 0.86 },
  pull: { az: -28, el: 30, near: 0.86 },
  sort: { az: -20, el: 42, near: 1.02 },
  pour: { az: -24, el: 27, near: 1.12 },
}

function doingSeen({ verb, items }: { readonly verb: Verb; readonly items: Items }, seen: Seen, upright: boolean) {
  const usual = items.rows.map(({ width }) => width).toSorted((a, b) => a - b)[items.rows.length >> 1]!
  const all = around(items.rows.filter(({ width }) => width <= 1.6 * usual))
  const more = verb === "pull" ? Math.min(all.width * 0.16, all.height * 0.3) : 0
  const box = { ...all, x: all.x - more, y: all.y - more, width: all.width + more, height: all.height + more }
  const [x, y] = middleOf(box)
  const { az, el, near } = lookings[verb]
  return { x, y, high: 10, far: seen(box) * near * (upright ? 1.25 : 1), az: upright ? az / 2 : az, el }
}

type Staging = Places & {
  readonly doing: { readonly verb: Verb; readonly items: Items } | null
  readonly pieces: readonly Piece[]
  readonly stands: Stands
  readonly width: number
  readonly height: number
  readonly unit: number
}

export function viewsOf(staging: Staging, { press: pressed, arrives, falls, lands }: Times, ratio: number): View[] {
  const { press, hero, words, pieces, stands, width, height, unit, doing } = staging
  const [pressX, pressY] = middleOf(press)
  const fit = Math.max(width, height * ratio) / 2 / halfFilm
  const centred = (x: number, y: number, high = 0) => [x - width / 2, y - height / 2, high] as const
  const seen = (box: Box) => Math.max(box.width, box.height * ratio) / 2 / halfFilm
  const upright = ratio < 1
  function closeOn(line: Box): readonly View[] {
    const letter = Math.max(8 * unit, Math.min(line.height, 60 * unit))
    const tail = Math.min(line.width, 24 * letter)
    const asked = around([{ ...line, x: line.x + line.width - tail, width: tail }, press])
    const [x, y] = middleOf(asked)
    return [
      {
        at: 0,
        look: centred(line.x + line.width * 0.12, line.y + line.height * 0.4, letter * 0.2),
        far: Math.max(90 * unit, letter * 5.5),
        az: -34,
        el: 13,
      },
      {
        at: pressed * 0.6,
        look: centred(x, y, 4 * unit),
        far: Math.max(150 * unit, letter * 9, seen(asked) * 1.1),
        az: -14,
        el: 22,
      },
    ]
  }
  const town = doing === null ? townSeen(hero, pieces, stands, seen, upright) : doingSeen(doing, seen, upright)
  const built = arrives + Math.min(0.4, (falls - arrives) * 0.3)
  const button = {
    at: pressed + Math.min(0.1, (arrives - pressed) * 0.2),
    look: centred(pressX, pressY, 5 * unit),
    far: Math.max(190 * unit, Math.min(press.width * 2.4, press.height * 8)),
    az: 16,
    el: 27,
  }
  const whole = { look: [0, 0, 0], far: fit, az: 0, el: 90 } as const
  return [
    ...(words === null
      ? [
          { at: 0, ...whole },
          { at: pressed * opensFor, ...whole },
          { ...button, at: pressed * settles, far: button.far * 1.12, az: 6, el: 38 },
        ]
      : closeOn(words)),
    button,
    {
      at: mix(pressed, arrives, 0.7),
      look: centred(mix(pressX, town.x, 0.5), mix(pressY, town.y, 0.5), 20 * unit),
      far: town.far * 0.9,
      az: town.az * 0.3,
      el: 24,
    },
    {
      at: built,
      look: centred(town.x, town.y, town.high * 0.9),
      far: town.far * 0.84,
      az: town.az * 1.2,
      el: town.el,
    },
    {
      at: mix(built, falls, 0.6),
      look: centred(town.x, town.y, town.high),
      far: town.far * 0.96,
      az: town.az * 0.9,
      el: town.el + 1,
    },
    {
      at: falls + Math.min(0.3, (lands - falls) * 0.2),
      look: centred(town.x, town.y, town.high),
      far: town.far * 1.1,
      az: town.az * 0.62,
      el: town.el + 8,
    },
    { at: lands, ...whole },
  ]
}
