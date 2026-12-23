import { niceTicks } from "@airdesign/taste"

import { type Asked, stop, type Stretch } from "./timeline-input.js"

type Piece = Stretch & { readonly x: number; readonly perUnit: number; readonly large: boolean }

export type Scale = {
  readonly pieces: readonly Piece[]
  readonly times: number
  readonly x: (at: number) => number
}

const shares = [0.5, 0.6, 0.7, 0.8]
const tickRoom = 1.5
const digits = 12

const lengthOf = (stretches: readonly Stretch[]) => stretches.reduce((sum, { from, to }) => sum + to - from, 0)

export function wholeOf({ spans, moments }: Asked): Stretch {
  const times = [...spans.flatMap(({ from, to }) => [from, to]), ...moments.map(({ at }) => at)]
  const whole = { from: Math.min(...times), to: Math.max(...times) }
  return whole.to > whole.from ? whole : stop("moments", "Everything is at one time. Give a span, or two times.")
}

function cutUp(whole: Stretch, zoom: readonly Stretch[]): readonly (Stretch & { readonly large: boolean })[] {
  const edges = [...new Set([whole.from, ...zoom.flatMap(({ from, to }) => [from, to]), whole.to])]
  return edges.slice(1).map((to, at) => {
    const from = edges[at]!
    return { from, to, large: zoom.some((each) => each.from <= from && each.to >= to) }
  })
}

function scaled(whole: Stretch, asked: Asked, times: number): Scale {
  const parts = cutUp(whole, asked.zoom)
  const large = lengthOf(parts.filter((part) => part.large))
  const inset = asked.tick.w / 2
  const unit = (asked.box.w - 2 * inset) / (lengthOf(parts) - large + large * times)
  let x = asked.box.x + inset
  const pieces = parts.map((part) => {
    const piece = { ...part, x, perUnit: part.large ? unit * times : unit }
    x += (part.to - part.from) * piece.perUnit
    return piece
  })
  return {
    pieces,
    times,
    x: (at) => {
      const piece = pieces.find(({ to }) => at <= to) ?? pieces.at(-1)!
      return piece.x + (at - piece.from) * piece.perUnit
    },
  }
}

function checkZoom(whole: Stretch, zoom: readonly Stretch[]) {
  const words = `${String(whole.from)} to ${String(whole.to)}`
  for (const [at, { from, to }] of zoom.entries()) {
    if (from < whole.from || to > whole.to) stop("zoom", `Keep zoom inside the time drawn, ${words}.`)
    if (at > 0 && from < zoom[at - 1]!.to) stop("zoom", "Two zoom stretches overlap. Join them.")
  }
}

export function scalesOf(asked: Asked): readonly Scale[] {
  if (asked.box.w < asked.tick.w * 3) stop("box", "The box is too narrow for a time axis. Make it wider.")
  const whole = wholeOf(asked)
  if (asked.zoom.length === 0) return [scaled(whole, asked, 1)]
  checkZoom(whole, asked.zoom)
  const large = lengthOf(asked.zoom)
  const rest = whole.to - whole.from - large
  const times = shares.map((share) => Math.floor((share * rest) / ((1 - share) * large))).filter((each) => each > 1)
  if (times.length === 0)
    stop("zoom", "The zoom already covers most of the time, so it cannot grow. Name a shorter stretch, or drop zoom.")
  return [...new Set(times)].map((each) => scaled(whole, asked, each))
}

const plain = (at: number) => Number(at.toPrecision(digits))

function checkedTicks(ticks: readonly number[], scale: Scale, least: number): readonly number[] {
  const { from } = scale.pieces[0]!
  const { to } = scale.pieces.at(-1)!
  const sorted = ticks.toSorted((a, b) => a - b)
  for (const [i, at] of sorted.entries()) {
    if (at < from || at > to)
      stop("ticks", `Tick ${String(at)} is outside the time drawn, ${String(from)} to ${String(to)}.`)
    const before = sorted[i - 1]
    if (before !== undefined && scale.x(at) - scale.x(before) < least)
      stop("ticks", `Ticks ${String(before)} and ${String(at)} are too close for their labels. Leave one out.`)
  }
  return sorted
}

function roundTicks({ from, to }: Stretch, width: number, least: number): readonly number[] {
  const all = niceTicks([from, to], false).at
  const halves = niceTicks([0, (to - from) / 2], false).at
  const step = halves[1]! - halves[0]!
  if (step * width < least * tickRoom * (to - from)) return all
  const first = Math.ceil(plain(from / step))
  return Array.from({ length: Math.floor(plain(to / step)) - first + 1 }, (_, at) => (first + at) * step)
}

export function ticksOf(scale: Scale, given: readonly number[] | undefined, least: number): readonly number[] {
  if (given !== undefined) return checkedTicks(given, scale, least)
  const whole = { from: scale.pieces[0]!.from, to: scale.pieces.at(-1)!.to }
  const large = scale.pieces.filter((piece) => piece.large)
  const kept: number[] = []
  for (const { from, to } of [...large, whole])
    for (const tick of roundTicks({ from, to }, scale.x(to) - scale.x(from), least)) {
      const at = plain(tick)
      if (at < from || at > to) continue
      if (kept.every((other) => Math.abs(scale.x(other) - scale.x(at)) >= least)) kept.push(at)
    }
  return kept.toSorted((a, b) => a - b)
}
