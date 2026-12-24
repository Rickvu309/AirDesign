import {
  arc,
  at,
  between,
  clamp,
  during,
  easeInOut,
  easeOut,
  hump,
  lerp,
  mixInk,
  spring,
  type Point,
} from "@/motion/motion"
import { baseline, lineBaseline, middle, type Glyph, type Stage } from "./stage"

export type Piece = Point & {
  readonly width: number
  readonly height: number
  readonly radius: number
  readonly turn: number
  readonly ink: string
}

const barHeights = [
  0.16, 0.2, 0.18, 0.26, 0.24, 0.31, 0.28, 0.36, 0.42, 0.38, 0.47, 0.45, 0.55, 0.52, 0.63, 0.7, 0.68, 0.8, 0.88, 1,
]
export const pieces = barHeights.map((_, index) => index)
export const topBar = pieces.length - 1
const barFloor = 480
const walked = 15

export const cue = {
  jump: 0.95,
  walk: 1.55,
  kick: 3.78,
  climb: 5.2,
  pull: 7,
  crowd: 8.4,
  surf: 9.2,
  slides: 11.3,
  grow: 12.75,
  answer: 13.75,
  style: 14.75,
  cheer: 16.62,
  home: 17.75,
  end: 19,
} as const

const stride = (step: number) => (step < walked ? 0.13 : 0.2)
export const lands = (step: number) =>
  step < walked ? cue.walk + Math.max(0, step - 1) * 0.13 : cue.climb + (step - walked) * 0.2
export const lifts = (step: number) => lands(step) - stride(step)
const hardens = (index: number) =>
  index >= walked ? cue.kick + 0.05 + (index - walked) * 0.03 : 4 + (walked - 1 - index) * 0.035
export const crowdFrom = (index: number) => cue.crowd + index * 0.02
export const slideFrom = (index: number) => cue.slides + index * 0.018

export function pulled(time: number) {
  const since = time - cue.pull - 0.9
  if (since < 0) return easeInOut(during(time, cue.pull, cue.pull + 0.9))
  return 1 + 0.1 * Math.exp(-5 * since) * Math.sin(16 * since)
}

function mixPiece(from: Piece, to: Piece, part: number, inkPart = part): Piece {
  return {
    ...between(from, to, part),
    width: Math.max(0, lerp(from.width, to.width, part)),
    height: Math.max(0, lerp(from.height, to.height, part)),
    radius: Math.max(0, lerp(from.radius, to.radius, part)),
    turn: lerp(from.turn, to.turn, part),
    ink: mixInk(from.ink, to.ink, clamp(inkPart)),
  }
}

const raised = (piece: Piece, lift: number): Piece => ({ ...piece, y: piece.y - lift })
const scaled = (piece: Piece, part: number): Piece => ({
  ...piece,
  width: piece.width * part,
  height: piece.height * part,
})

function pressed(index: number, time: number) {
  const since = time - lands(index)
  if (index >= walked || since <= 0 || time > hardens(index)) return { dip: 0, lit: 0 }
  const weight = index < 2 ? 44 : 29
  return { dip: weight * Math.exp(-6 * since) * Math.sin(15 * since), lit: Math.exp(-3.2 * since) }
}

const flight = 0.78
const squashed = 0.2
const kicked = (index: number) => index >= walked
const slotX = (index: number) => 144 + index * 41.5
const centerOf = ({ x, left, right }: Glyph) => x + (left + right) / 2
const barInk = ({ inks }: Stage, index: number) =>
  index === topBar ? inks.blue : mixInk(inks.soft, inks.blue, index / 26)
const sinks = (index: number) => hardens(index) + (kicked(index) ? flight : 0)

export type FlyingLetter = Point & { readonly turn: number; readonly tall: number; readonly ink: string }

export function letterPose(stage: Stage, index: number, time: number): FlyingLetter {
  const { ink, blue } = stage.inks
  const { dip, lit } = pressed(index, time)
  const from = { x: centerOf(at(stage.headline, index)), y: baseline + dip }
  const since = time - hardens(index)
  const tall = 1 - easeInOut(during(time, sinks(index), sinks(index) + squashed))
  if (!kicked(index)) {
    const tint = mixInk(mixInk(ink, blue, lit), barInk(stage, index), clamp(since / squashed))
    return { ...from, turn: 0, tall, ink: tint }
  }
  const part = clamp(since / flight)
  const foot = arc(from, { x: slotX(index), y: barFloor }, part, 150 + (index - walked) * 34)
  return { ...foot, turn: part * Math.PI * 2, tall, ink: mixInk(ink, barInk(stage, index), part) }
}

export function barPiece(stage: Stage, index: number, time: number): Piece {
  const since = time - sinks(index) - 0.04
  const pull = pulled(time - (topBar - index) * 0.012)
  const full = at(barHeights, index) * 250 * (1 + 0.36 * pull * (index / topBar) ** 4)
  const height = full * Math.max(0, spring(since, 6.5, 10))
  const part = kicked(index) ? 1 : easeInOut(clamp(since / 0.5))
  return {
    x: lerp(centerOf(at(stage.headline, index)), slotX(index), part),
    y: barFloor - height / 2,
    width: lerp(16, 28, easeOut(clamp(since / 0.4))),
    height,
    radius: 7,
    turn: 0,
    ink: barInk(stage, index),
  }
}

export function topOf(stage: Stage, index: number, time: number): Point {
  const letter = letterPose(stage, index, time)
  const bar = barPiece(stage, index, time)
  const letterTop = letter.y - at(stage.headline, index).rise * letter.tall
  return { x: bar.x, y: Math.min(letterTop, bar.y - bar.height / 2) }
}

const rows = [
  { from: 0, count: 6, gap: 128, y: 506, size: 1.25 },
  { from: 6, count: 7, gap: 118, y: 414, size: 1.05 },
  { from: 13, count: 7, gap: 106, y: 330, size: 0.88 },
]
export const seats = rows.flatMap(({ from, count, gap, y, size }) =>
  Array.from({ length: count }, (_, place) => ({
    index: from + place,
    x: middle + (place - (count - 1) / 2) * gap,
    y,
    size,
  })),
)
export type Seat = (typeof seats)[number]

const convinced = ({ index, x }: Seat) => cue.surf - 0.05 + ((880 - x) / 690) * 1.7 + ((index * 7) % 5) * 0.025
export const cheer = (seat: Seat, time: number) => clamp(spring(time - convinced(seat), 8, 14), 0, 1.2)
export function hop(seat: Seat, time: number) {
  const since = time - convinced(seat)
  return since > 0 ? -24 * Math.exp(-3 * since) * Math.abs(Math.sin(8 * since)) : 0
}
export const seatInk = ({ inks }: Stage, seat: Seat, time: number) =>
  mixInk(inks.crowd, inks.blue, clamp(cheer(seat, time)))

const headPiece = (stage: Stage, seat: Seat, time: number): Piece => ({
  x: seat.x,
  y: seat.y - 34 * seat.size + hop(seat, time),
  width: 42 * seat.size,
  height: 42 * seat.size,
  radius: 21 * seat.size,
  turn: 0,
  ink: seatInk(stage, seat, time),
})

export function crowdPiece(stage: Stage, seat: Seat, time: number): Piece {
  const since = time - crowdFrom(seat.index)
  const moved = mixPiece(
    barPiece(stage, seat.index, time),
    headPiece(stage, seat, time),
    spring(since, 8, 6),
    since * 2.5,
  )
  return raised(moved, hump(clamp(since / 0.55)) * (seat.index % 2 ? 46 : 18))
}

type Part = readonly [x: number, y: number, width: number, height: number, radius: number]
const card: Part = [0, 0, 250, 150, 12]
const title: Part = [-50, -42, 110, 16, 5]
const pictures: readonly Part[] = [
  [-60, 22, 90, 62, 8],
  [-60, 22, 40, 62, 8],
  [0, 22, 190, 54, 8],
  [60, 22, 62, 62, 31],
  [60, 22, 90, 62, 8],
]
const details: readonly Part[] = [
  [45, 22, 70, 12, 6],
  [-5, 8, 40, 90, 6],
  [0, 22, 150, 10, 6],
  [-40, 22, 80, 12, 6],
  [-45, 22, 64, 44, 6],
]
const middleSlide = 2

function slidePiece({ inks }: Stage, index: number, time: number): Piece {
  const slide = index % 5
  const side = slide - middleSlide
  const chosen = side === 0
  const layer = Math.floor(index / 5)
  const [dx, dy, width, height, radius] = at([card, title, at(pictures, slide), at(details, slide)], layer)
  const ink = at(
    chosen ? [inks.blue, inks.paper, inks.paper, inks.blue] : [inks.paper, inks.ink, inks.blue, inks.soft],
    layer,
  )
  const turn = side * 0.17
  const sway = chosen ? 0 : Math.sin(time * 2.4 + slide) * 4
  return {
    x: middle + side * 178 + dx * Math.cos(turn) - dy * Math.sin(turn),
    y: 378 + side * side * 15 + sway + dx * Math.sin(turn) + dy * Math.cos(turn),
    width,
    height,
    radius,
    turn,
    ink,
  }
}

export function bump(x: number, time: number) {
  const since = time - cue.cheer - Math.abs(x - 470) * 0.00035
  return since > 0 ? -40 * Math.exp(-5 * since) * Math.sin(10 * since) : 0
}

export function blockPiece(stage: Stage, time: number): Piece {
  const { block, inks } = stage
  const grown = easeInOut(during(time, cue.grow, cue.grow + 0.95))
  const rested: Piece = { ...block, radius: 30, turn: 0, ink: inks.blue }
  return raised(mixPiece(slidePiece(stage, middleSlide, time), rested, grown), -bump(middle, time))
}

export const slideOrder = [0, 4, 1, 3, middleSlide].flatMap((slide) => [slide, slide + 5, slide + 10, slide + 15])
const sources = slideOrder.filter((index) => index % 5 !== middleSlide).toSorted((a, b) => (a % 5) - (b % 5) || a - b)
export const letterOf = (stage: Stage, index: number) => {
  const slot = sources.indexOf(index)
  return slot >= 0 && slot < stage.line.length ? slot : null
}
export const letterFrom = (slot: number) => cue.grow + 0.1 + slot * 0.035

export function movingSlide(stage: Stage, index: number, time: number): Piece {
  const seat = at(seats, index)
  const since = time - slideFrom(index)
  const head = { ...headPiece(stage, seat, time), ink: stage.inks.blue }
  const target = index === middleSlide ? blockPiece(stage, time) : slidePiece(stage, index, time)
  const settled = mixPiece(head, target, spring(since, 6.5, 9), since * 3)
  if (index % 5 === middleSlide)
    return index === middleSlide ? settled : scaled(settled, 1 - during(time, cue.grow - 0.03, cue.grow + 0.2))
  const slot = letterOf(stage, index)
  const leaving = time - letterFrom(slot ?? 0)
  if (leaving <= 0) return settled
  if (slot === null) return scaled(settled, 1 - clamp(leaving / 0.3))
  const part = easeInOut(clamp(leaving / 0.55))
  const glyph = at(stage.line, slot)
  const seed = {
    x: centerOf(glyph),
    y: lineBaseline - glyph.rise / 2,
    width: 16,
    height: 16,
    radius: 8,
    turn: 0,
    ink: stage.inks.blue,
  }
  const shrunk = 1 - during(leaving, 0.5, 0.62)
  return scaled(raised(mixPiece(settled, seed, part, leaving * 3), hump(part) * 30), shrunk)
}

export function wordPose({ line, inks }: Stage, slot: number, time: number): FlyingLetter {
  const glyph = at(line, slot)
  const since = time - letterFrom(slot) - 0.46
  const x = centerOf(glyph)
  return {
    x,
    y: lineBaseline + bump(x, time),
    turn: 0,
    tall: spring(since, 9, 14),
    ink: mixInk(inks.blue, inks.ink, clamp(since * 4)),
  }
}

export function wantPose({ want }: Stage, time: number) {
  const part = easeInOut(during(time, cue.style, cue.style + 0.7))
  return {
    part,
    x: want.x,
    y: lerp(lineBaseline, 294, part) + bump(want.x, time),
    size: lerp(72, 104, part),
    turn: -0.1 * part,
  }
}
