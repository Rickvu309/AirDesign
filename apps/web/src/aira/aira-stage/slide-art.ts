import { lerp, mixInk } from "@/motion/motion"
import { fullTurn, quarterTurn, spring, type Spring } from "@/motion/springs"

export const slideWidth = 44
export const slideHeight = 25

export type Inks = {
  readonly blue: string
  readonly middle: string
  readonly pale: string
  readonly ink: string
  readonly edge: string
  readonly paper: string
  readonly hands: string
}
type Tone = "blue" | "middle" | "pale" | "ink"
export type Method = "head" | "boot" | "push" | "ball"
export type Part = {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly tone: Tone
  readonly round: number
  readonly method: Method
}
export type LaidPart = { readonly part: Part; on: boolean; readonly grown: Spring }

const part = (
  x: number,
  y: number,
  width: number,
  height: number,
  tone: Tone,
  round: number,
  method: Method,
): Part => ({ x, y, width, height, tone, round, method })

const bars = [
  part(4, 4, 21, 3, "ink", 1, "head"),
  part(4, 16, 9, 5, "pale", 1.5, "boot"),
  part(16, 13, 9, 8, "middle", 1.5, "boot"),
  part(28, 9, 9, 12, "blue", 1.5, "boot"),
]
const picture = [part(4, 4, 26, 3, "ink", 1, "head"), part(4, 10, 36, 11, "blue", 2, "push")]
const pie = [
  part(4, 4, 17, 3, "ink", 1, "head"),
  part(27, 8, 13, 13, "blue", 6.5, "ball"),
  part(4, 13, 17, 3, "pale", 1, "head"),
]

export const slideKinds = 3
const partsOf = (row: number) => (row % slideKinds === 0 ? bars : row % slideKinds === 1 ? picture : pie)
export const layParts = (row: number, on: boolean): LaidPart[] =>
  partsOf(row).map((each) => ({ part: each, on, grown: spring(on ? 1 : 0) }))

export function drawBar(
  pen: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  round: number,
) {
  pen.beginPath()
  pen.roundRect(x, y, width, height, Math.max(0, Math.min(round, width / 2, height / 2)))
  pen.fill()
}

function drawPart(pen: CanvasRenderingContext2D, { part: it, grown }: LaidPart, inks: Inks, faded: number) {
  const { width, height } = it
  pen.save()
  pen.translate(it.x + width / 2, it.y + height)
  pen.scale(it.method === "boot" ? 1 : 2 - grown.at, grown.at)
  pen.fillStyle = mixInk(inks[it.tone], inks.paper, faded * 0.5)
  drawBar(pen, -width / 2, -height, width, height, it.round)
  pen.fillStyle = mixInk(inks.pale, inks.paper, faded * 0.5)
  if (it.method === "ball") {
    pen.beginPath()
    pen.moveTo(0, -height / 2)
    pen.arc(0, -height / 2, width / 2, -quarterTurn, 0.5)
    pen.fill()
  }
  if (it.method === "push") {
    pen.beginPath()
    pen.moveTo(-14, 0)
    pen.lineTo(-6, -7)
    pen.lineTo(0, -2.5)
    pen.lineTo(4, -5)
    pen.lineTo(11, 0)
    pen.fill()
    pen.beginPath()
    pen.arc(11, -8, 1.5, 0, fullTurn)
    pen.fill()
  }
  pen.restore()
}

export function drawCard(pen: CanvasRenderingContext2D, parts: readonly LaidPart[], inks: Inks, faded = 0) {
  const shown = pen.globalAlpha
  pen.globalAlpha = lerp(0, 0.08, shown)
  pen.fillStyle = inks.ink
  drawBar(pen, -slideWidth / 2 + 0.5, -slideHeight + 1.2, slideWidth - 1, slideHeight, 3)
  pen.globalAlpha = shown
  pen.fillStyle = inks.paper
  pen.strokeStyle = inks.edge
  pen.lineWidth = 1
  drawBar(pen, -slideWidth / 2 + 0.5, -slideHeight + 0.5, slideWidth - 1, slideHeight - 1, 2.5)
  pen.stroke()
  pen.translate(-slideWidth / 2, -slideHeight)
  for (const each of parts) if (each.on) drawPart(pen, each, inks, faded)
}
