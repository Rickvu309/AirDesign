import type { Box, Piece } from "./pieces.js"
import { around, holds, type Stand, type Stands } from "./plan.js"

export type Item = { readonly box: Box; readonly row: number }
export type Items = {
  readonly upright: boolean
  readonly all: readonly Item[]
  readonly rows: readonly Box[]
  readonly of: readonly (number | null)[]
}

const mostLines = 40
const overlap = 0.4
const besides = 40

function bands(boxes: readonly Box[]): number[][] {
  const rows: { bottom: number; top: number; at: number[] }[] = []
  for (const at of [...boxes.keys()].toSorted((a, b) => boxes[a]!.y - boxes[b]!.y)) {
    const { y, height } = boxes[at]!
    const row = rows.at(-1)
    const shared = row === undefined ? 0 : Math.min(row.bottom, y + height) - y
    if (row !== undefined && shared > overlap * Math.min(height, row.bottom - row.top)) {
      row.at.push(at)
      row.bottom = Math.max(row.bottom, y + height)
    } else rows.push({ bottom: y + height, top: y, at: [at] })
  }
  return rows.map(({ at }) => at)
}

function beside(pieces: readonly Piece[], bar: number, { along }: Stand, hero: Box, unit: number): number[] {
  const seenAlong = ({ x, y, width, height }: Box) =>
    along === 0
      ? { from: x, to: x + width, middle: y + height / 2, thick: height }
      : { from: y, to: y + height, middle: x + width / 2, thick: width }
  const own = seenAlong(pieces[bar]!)
  const level = [...pieces.keys()]
    .filter((index) => {
      const { middle, thick } = seenAlong(pieces[index]!)
      const near = Math.abs(middle - own.middle) < 0.6 * own.thick && thick < 1.7 * own.thick
      return near && holds(hero, pieces[index]!)
    })
    .toSorted((a, b) => seenAlong(pieces[a]!).from - seenAlong(pieces[b]!).from)
  const reaching = (indexes: readonly number[], step: 1 | -1) => {
    let edge = step > 0 ? own.to : own.from
    return indexes.filter((index) => {
      const { from, to } = seenAlong(pieces[index]!)
      if (step > 0 ? from > edge + besides * unit : to < edge - besides * unit) return false
      edge = step > 0 ? Math.max(edge, to) : Math.min(edge, from)
      return true
    })
  }
  const place = level.indexOf(bar)
  return [bar, ...reaching(level.slice(place + 1), 1), ...reaching(level.slice(0, place).toReversed(), -1)]
}

const beads = (boxes: readonly Box[], hero: Box) =>
  boxes.length > 2 &&
  bands(boxes).every((row) => row.length === 1) &&
  Math.max(...boxes.map(({ width }) => width)) < 0.35 * hero.width

function captions(pieces: readonly Piece[], home: number, stands: Stands, unit: number): number[] {
  const { x, y, width, height, deep } = pieces[home]!
  const below = [...stands.keys()].map((other) => pieces[other]!.y).filter((top) => top > y + height)
  const under = { x, y: y + height, width, height: Math.min(110 * unit, ...below.map((top) => top - y - height)) }
  return [...pieces.keys()].filter((index) => {
    const piece = pieces[index]!
    return piece.deep === deep && piece.height < 60 * unit && piece.width <= width && holds(under, piece)
  })
}

function tagOf(pieces: readonly Piece[], letter: number, hero: Box, unit: number): number {
  let best = letter
  for (let at = pieces[letter]!.under; at >= 0; at = pieces[at]!.under)
    if (pieces[at]!.height <= 72 * unit && pieces[at]!.width < 0.95 * hero.width) best = at
  return best
}

function groupsIn(pieces: readonly Piece[], hero: Box, stands: Stands, unit: number): number[][] {
  const homes = [...stands]
  if (
    homes.length > 1 &&
    !(
      homes[0]![1].lean < 90 &&
      beads(
        homes.map(([home]) => pieces[home]!),
        hero,
      )
    )
  )
    return homes.map(([home, stand]) =>
      stand.lean < 90 ? [home, ...captions(pieces, home, stands, unit)] : beside(pieces, home, stand, hero, unit),
    )
  const rule = ({ width, height }: Box) => Math.min(width, height) < 3 * unit && Math.max(width, height) > 40 * unit
  const letters = [...pieces.keys()].filter((index) => {
    const piece = pieces[index]!
    return piece.own === null && holds(hero, piece) && !rule(piece)
  })
  const tagged = [...new Set(letters.map((index) => tagOf(pieces, index, hero, unit)))]
  const lines = bands(tagged.map((index) => pieces[index]!)).map((line) => line.map((at) => tagged[at]!))
  const many = Math.ceil(lines.length / mostLines)
  return Array.from({ length: Math.ceil(lines.length / many) }, (_, at) =>
    lines.slice(at * many, (at + 1) * many).flat(),
  )
}

export function itemsIn(pieces: readonly Piece[], hero: Box, stands: Stands, unit: number): Items {
  const groups = groupsIn(pieces, hero, stands, unit)
  const boxes = groups.map((group) => around(group.map((index) => pieces[index]!)))
  const rows = bands(boxes)
  const placed = new Map(groups.flatMap((group, at) => group.map((index) => [index, at] as const)))
  return {
    upright: [...stands.values()].some(({ along, lean }) => along === 1 && lean === 90),
    all: boxes.map((box, at) => ({ box, row: rows.findIndex((row) => row.includes(at)) })),
    rows: rows.map((row) => around(row.map((at) => boxes[at]!))),
    of: pieces.map((_, index) => {
      let at = index
      while (at >= 0 && !placed.has(at)) at = pieces[at]!.under
      return at < 0 ? null : placed.get(at)!
    }),
  }
}
