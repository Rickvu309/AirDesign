import type { Pose } from "./character"
import { easeInOut, type Point } from "@/motion/motion"
import type { FlyingLetter, Piece } from "./pieces"
import { baseline, fontOf, type Glyph, type Pen, type Stage } from "./stage"

const starPath = "M0-4c.43 2.37 1.63 3.57 4 4-2.37.43-3.57 1.63-4 4-.43-2.37-1.63-3.57-4-4 2.37-.43 3.57-1.63 4-4z"

const arts = new Map<string, Path2D>()
export function fillArt(pen: Pen, path: string) {
  const art = arts.get(path) ?? new Path2D(path)
  arts.set(path, art)
  pen.fill(art)
}

export function placed(pen: Pen, { x, y }: Point, turn: number, scale: number, draw: () => void) {
  pen.save()
  pen.translate(x, y)
  pen.rotate(turn)
  pen.scale(scale, scale)
  draw()
  pen.restore()
}

export function fillPiece(pen: Pen, { x, y, width, height, radius, turn, ink }: Piece) {
  if (width <= 0 || height <= 0) return
  placed(pen, { x, y }, turn, 1, () => {
    pen.fillStyle = ink
    pen.beginPath()
    pen.roundRect(-width / 2, -height / 2, width, height, Math.min(radius, width / 2, height / 2))
    pen.fill()
  })
}

export function fillShaded(pen: Pen, piece: Piece, shade: string, depth: number) {
  pen.save()
  pen.shadowColor = shade
  pen.shadowBlur = 26 * depth
  pen.shadowOffsetY = 8 * depth
  fillPiece(pen, piece)
  pen.restore()
}

export function fillGlyph(pen: Pen, { letter, x }: Glyph, y: number, ink: string) {
  pen.fillStyle = ink
  pen.fillText(letter, x, y)
}

export function fillLetter(pen: Pen, { letter, left, right, rise }: Glyph, pose: FlyingLetter, wide = 1) {
  if (pose.tall <= 0) return
  pen.save()
  pen.translate(pose.x, pose.y - rise / 2)
  pen.rotate(pose.turn)
  pen.translate(0, rise / 2)
  pen.scale(wide, pose.tall)
  pen.fillStyle = pose.ink
  pen.fillText(letter, -(left + right) / 2, 0)
  pen.restore()
}

export function fillStar(pen: Pen, place: Point, turn: number, scale: number, ink: string) {
  placed(pen, place, turn, scale, () => {
    pen.fillStyle = ink
    fillArt(pen, starPath)
  })
}

export function drawAira(pen: Pen, { size, legs, star }: Pose, ink: string) {
  pen.strokeStyle = ink
  pen.lineWidth = 2 * size
  pen.lineCap = "round"
  pen.beginPath()
  for (const { hip, foot } of legs) {
    pen.moveTo(hip.x, hip.y)
    pen.lineTo(foot.x, foot.y)
  }
  pen.stroke()
  fillStar(pen, star, star.turn, star.size, ink)
}

export function drawPill(pen: Pen, stage: Stage, place: Point, words: string, scale: number) {
  placed(pen, place, 0, scale, () => {
    pen.fillStyle = stage.inks.ink
    pen.beginPath()
    pen.roundRect(-58, -26, 116, 52, 26)
    pen.fill()
    pen.fillStyle = stage.inks.paper
    pen.font = fontOf(stage.font, 28)
    pen.textAlign = "center"
    pen.fillText(words, 0, 10)
  })
}

export function drawSelection(pen: Pen, stage: Stage, piece: Omit<Piece, "ink" | "radius">, label?: string) {
  const { width, height } = piece
  placed(pen, piece, piece.turn, 1, () => {
    pen.strokeStyle = stage.inks.ink
    pen.lineWidth = 2.5
    pen.strokeRect(-width / 2, -height / 2, width, height)
    pen.fillStyle = stage.inks.paper
    for (const x of [-width / 2, width / 2])
      for (const y of [-height / 2, height / 2]) {
        pen.fillRect(x - 6, y - 6, 12, 12)
        pen.strokeRect(x - 6, y - 6, 12, 12)
      }
    if (label === undefined) return
    pen.font = fontOf(stage.font, 17)
    pen.textAlign = "center"
    const wide = pen.measureText(label).width + 16
    pen.fillStyle = stage.inks.ink
    pen.beginPath()
    pen.roundRect(-wide / 2, height / 2 + 12, wide, 26, 6)
    pen.fill()
    pen.fillStyle = stage.inks.paper
    pen.fillText(label, 0, height / 2 + 31)
  })
}

type Hand = {
  readonly place: Point
  readonly name: string
  readonly press: number
  readonly shown: number
  readonly raised: number
}

export function drawHand(pen: Pen, stage: Stage, { place, name, press, shown, raised }: Hand) {
  const { ink, paper, shade } = stage.inks
  const top = 17 - easeInOut(raised) * 46
  pen.globalAlpha = shown
  placed(pen, place, 0, 1.55 - press * 0.2, () => {
    pen.font = fontOf(stage.font, 14)
    pen.shadowColor = shade
    pen.shadowBlur = 8
    pen.shadowOffsetY = 3
    pen.fillStyle = ink
    pen.strokeStyle = paper
    pen.lineWidth = 2
    pen.lineJoin = "round"
    pen.beginPath()
    pen.moveTo(0, 0)
    pen.lineTo(5.5, 18)
    pen.lineTo(9.2, 10.6)
    pen.lineTo(17, 8)
    pen.closePath()
    pen.roundRect(13, top, pen.measureText(name).width + 18, 24, 12)
    pen.stroke()
    pen.fill()
    pen.shadowColor = "transparent"
    pen.fillStyle = paper
    pen.fillText(name, 22, top + 17)
  })
  pen.globalAlpha = 1
}

export function drawGuides(pen: Pen, { block, inks }: Stage, strength: number) {
  const left = block.x - block.width / 2
  const right = block.x + block.width / 2
  pen.save()
  pen.globalAlpha = strength
  pen.strokeStyle = inks.guide
  pen.lineWidth = 2
  pen.beginPath()
  for (const x of [left, right]) {
    pen.moveTo(x, 195)
    pen.lineTo(x, baseline + 67)
  }
  pen.moveTo(left - 45, 292)
  pen.lineTo(right + 45, 292)
  pen.stroke()
  pen.restore()
}
