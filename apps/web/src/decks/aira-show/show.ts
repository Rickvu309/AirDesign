import type { Costume } from "@/christmas/season"
import { homeCopy } from "@/copy/home-copy"
import {
  drawAira,
  drawGuides,
  drawHand,
  drawPill,
  drawSelection,
  fillArt,
  fillGlyph,
  fillLetter,
  fillPiece,
  fillShaded,
  fillStar,
  placed,
} from "./brush"
import { bodyOf, poseAt } from "./character"
import type { ShowHands } from "./show-hands"
import { at, between, clamp, during, easeInOut, easeOut, hump, lerp, mixInk, spring, type Point } from "@/motion/motion"
import {
  barPiece,
  blockPiece,
  bump,
  cheer,
  crowdFrom,
  crowdPiece,
  cue,
  hop,
  letterFrom,
  letterOf,
  pieces,
  letterPose,
  pulled,
  seatInk,
  seats,
  slideFrom,
  slideOrder,
  movingSlide,
  topBar,
  wantPose,
  wordPose,
  type Piece,
  type Seat,
} from "./pieces"
import { answerSize, baseline, fontOf, letterSize, lineSize, middle, type Pen, type Stage } from "./stage"
import { wantArt, wantWidth } from "./want-art"

export const showEnds = cue.end

function drawLetters(pen: Pen, stage: Stage, time: number) {
  pen.font = fontOf(stage.font, letterSize)
  for (const index of pieces) {
    if (time >= crowdFrom(index)) continue
    fillPiece(pen, barPiece(stage, index, time))
    fillLetter(pen, at(stage.headline, index), letterPose(stage, index, time))
  }
}

function drawGain(pen: Pen, stage: Stage, time: number) {
  const scale = spring(time - 6.45, 7, 12) * (1 - during(time, 8.15, 8.3))
  if (scale <= 0) return
  const { x, y, height } = barPiece(stage, topBar, time)
  const gain = Math.round(lerp(38, 64, clamp(pulled(time))))
  drawPill(pen, stage, { x: x - 86, y: y - height / 2 + 14 }, `+${String(gain)}%`, scale)
}

function drawBody(pen: Pen, stage: Stage, seat: Seat, time: number) {
  const risen = spring(time - 8.95 - seat.index * 0.015, 7, 11)
  const shown = clamp(risen) * (1 - during(time, cue.slides - 0.15, cue.slides + 0.15))
  if (shown <= 0) return
  const arm = cheer(seat, time)
  const ink = seatInk(stage, seat, time)
  const place = { x: seat.x, y: seat.y + hop(seat, time) + (1 - risen) * 24 }
  placed(pen, place, 0, seat.size, () => {
    pen.globalAlpha = shown
    if (arm > 0) {
      pen.strokeStyle = ink
      pen.lineWidth = 13 * Math.min(1, arm * 4)
      pen.lineCap = "round"
      pen.beginPath()
      pen.moveTo(27, 24)
      pen.quadraticCurveTo(lerp(34, 46, arm), lerp(28, 2, arm), lerp(32, 40, arm), lerp(32, -46, arm))
      pen.stroke()
    }
    pen.fillStyle = ink
    pen.beginPath()
    pen.moveTo(-36, 44)
    pen.lineTo(-36, 20)
    pen.quadraticCurveTo(-34, -6, 0, -6)
    pen.quadraticCurveTo(34, -6, 36, 20)
    pen.lineTo(36, 44)
    pen.fill()
  })
}

function drawCrowd(pen: Pen, stage: Stage, time: number) {
  pen.save()
  pen.beginPath()
  pen.rect(-middle, -middle, middle * 4, middle + stage.floor)
  pen.clip()
  for (const seat of seats.toReversed()) {
    drawBody(pen, stage, seat, time)
    if (time >= crowdFrom(seat.index) && time < slideFrom(seat.index)) fillPiece(pen, crowdPiece(stage, seat, time))
  }
  pen.restore()
}

const isWant = (slot: number) => {
  const { opening, styled } = homeCopy.headlineShow
  const from = opening.replaceAll(" ", "").length
  return slot >= from && slot < from + styled.length
}

function drawWord(pen: Pen, stage: Stage, slot: number, time: number) {
  if (isWant(slot) && time > cue.style - 0.15) return
  const pose = wordPose(stage, slot, time)
  pen.font = fontOf(stage.font, lineSize)
  fillLetter(pen, at(stage.line, slot), pose, pose.tall)
}

function drawSlides(pen: Pen, stage: Stage, time: number) {
  for (const index of slideOrder) {
    const since = time - slideFrom(index)
    if (since <= 0) continue
    const slot = letterOf(stage, index)
    const leaving = slot === null ? 0 : clamp((time - letterFrom(slot)) / 0.4)
    const piece = movingSlide(stage, index, time)
    const depth = index < 5 ? clamp(since) * (1 - leaving) : 0
    if (depth > 0) fillShaded(pen, piece, stage.inks.shade, depth)
    else fillPiece(pen, piece)
  }
  for (const slot of stage.line.keys()) drawWord(pen, stage, slot, time)
}

function drawWant(pen: Pen, stage: Stage, time: number) {
  if (time <= cue.style - 0.15) return
  const { x, y, size, turn, part } = wantPose(stage, time)
  const plain = 1 - during(part, 0.35, 0.65)
  const scale = size / lineSize
  placed(pen, { x, y: y - size * 0.36 }, turn, 1, () => {
    pen.fillStyle = mixInk(stage.inks.ink, stage.inks.coral, during(part, 0.4, 0.7))
    pen.globalAlpha = plain
    placed(pen, { x: 0, y: size * 0.36 }, 0, scale, () => {
      pen.font = fontOf(stage.font, lineSize)
      for (const [slot, { letter, x: left }] of stage.line.entries())
        if (plain > 0 && isWant(slot)) pen.fillText(letter, left - stage.want.x, 0)
    })
    pen.globalAlpha = 1 - plain
    placed(pen, { x: (-wantWidth * size) / 2000, y: size * 0.36 }, 0, size / 1000, () => fillArt(pen, wantArt))
  })
}

function drawAnswer(pen: Pen, stage: Stage, time: number) {
  if (time < cue.answer - 0.15) return
  const typed = Math.floor(clamp((time - cue.answer) / 0.095, 0, stage.answer.length))
  const y = baseline + bump(middle, time)
  pen.font = fontOf(stage.font, answerSize)
  for (const glyph of stage.answer.slice(0, typed)) fillGlyph(pen, glyph, y, stage.inks.paper)
  const blinking = time > cue.answer + 0.75
  if (time > cue.style || (blinking && Math.floor(time * 6) % 2 === 0)) return
  const last = stage.answer[typed - 1]
  pen.fillStyle = stage.inks.paper
  pen.fillRect(last ? last.x + last.width : at(stage.answer, 0).x, y - 150, 5, 188)
}

type Stop = readonly [time: number, place: Point, lift?: number]
function along(time: number, stops: readonly Stop[]): Point {
  let [from, place] = at(stops, 0)
  for (const [until, next, lift = 0] of stops) {
    if (time < until) {
      const part = easeInOut(during(time, from, until))
      return between(place, next, part, hump(part) * lift)
    }
    from = until
    place = next
  }
  return place
}

const wantBox = (stage: Stage, time: number) => {
  const { x, y, size, turn, part } = wantPose(stage, time)
  const plain = (stage.want.width * size) / lineSize
  const width = lerp(plain, (wantWidth * size) / 1000, during(part, 0.35, 0.65)) + 20
  return { x, y: y - size * 0.32, width, height: size * 1.04, turn }
}

const corner = ({ x, y, width, height, turn }: Omit<Piece, "ink" | "radius">, up: 1 | -1): Point => {
  const dx = width / 2
  const dy = (up * height) / 2
  return { x: x + dx * Math.cos(turn) - dy * Math.sin(turn), y: y + dx * Math.sin(turn) + dy * Math.cos(turn) }
}

const offstage = { x: 1060, y: 620 }

function handAt(stage: Stage, time: number): Point | null {
  if (time < 6.1 || (time > 8.6 && time < 12) || time > 18.2) return null
  const grip = (when: number) => {
    const { x, y, height } = barPiece(stage, topBar, when)
    return { x: x + 14, y: y - height / 2 }
  }
  if (time < 6.85) {
    return along(time, [
      [6.1, offstage],
      [6.85, grip(time), 60],
    ])
  }
  if (time < 8.05) return grip(time)
  if (time < 9) {
    return along(time, [
      [8.05, grip(8.05)],
      [8.6, { x: 1060, y: 330 }],
    ])
  }
  const slideCorner = (when: number) => corner(blockPiece(stage, when), 1)
  if (time < cue.grow) {
    return along(time, [
      [12, offstage],
      [12.6, slideCorner(cue.grow), 40],
    ])
  }
  if (time < cue.answer) return slideCorner(time)
  const wordCorner = (when: number) => corner(wantBox(stage, when), -1)
  if (time < 14.7) {
    return along(time, [
      [cue.answer, slideCorner(cue.answer)],
      [14.5, wordCorner(14.7), 30],
    ])
  }
  if (time < 15.5) return wordCorner(time)
  return along(time, [
    [15.5, wordCorner(15.5)],
    [16.55, { x: 504, y: 176 }, 40],
    [16.75, { x: 500, y: 178 }],
    [18.1, offstage, 30],
  ])
}

const visits = [
  [6.1, 8.6],
  [12, 18.1],
] as const
const holds = [
  [6.85, 8.05],
  [12.65, 13.75],
  [14.65, 15.5],
  [16.55, 16.75],
] as const
const fade = (time: number, from: number, to: number, over: number) =>
  during(time, from, from + over) * (1 - during(time, to - over, to))

function drawHandAtWork(pen: Pen, stage: Stage, time: number) {
  const place = handAt(stage, time)
  if (!place) return
  if (time > 6.85 && time < 8.15) {
    const bar = barPiece(stage, topBar, time)
    drawSelection(pen, stage, { ...bar, width: bar.width + 8, height: bar.height + 8 })
  }
  if (time > 12.55 && time < 14.5) {
    const block = blockPiece(stage, time)
    const label = `${String(Math.round(block.width))} × ${String(Math.round(block.height))}`
    drawSelection(pen, stage, block, time < cue.answer ? label : undefined)
  }
  if (time > cue.style - 0.15 && time < 15.55) drawSelection(pen, stage, wantBox(stage, time))
  const press = Math.max(...holds.map(([from, to]) => fade(time, from, to, 0.08)))
  const shown = Math.max(...visits.map(([from, to]) => fade(time, from, to, 0.3)))
  const raised = fade(time, 13.8, 15.8, 0.3)
  drawHand(pen, stage, { place, name: homeCopy.headlineShow.hand, press, shown, raised })
}

function drawSparks(pen: Pen, { inks }: Stage, time: number) {
  const part = during(time, cue.cheer, cue.cheer + 0.6)
  if (part <= 0 || part >= 1) return
  const reach = easeOut(part) * 140
  for (let spark = 0; spark < 16; spark += 1) {
    const angle = (spark / 16) * Math.PI * 2
    const place = { x: 496 + Math.cos(angle) * reach, y: 178 + Math.sin(angle) * reach * 0.75 }
    fillStar(pen, place, part * 3, 3.5 * (1 - part), at([inks.blue, inks.coral, inks.glow], spark % 3))
  }
}

export function drawShow(pen: Pen, stage: Stage, time: number, hands: ShowHands, costume?: Costume) {
  if (time < cue.surf) drawLetters(pen, stage, time)
  if (time < 8.4) drawGain(pen, stage, time)
  if (time > cue.crowd && time < 12.2) drawCrowd(pen, stage, time)
  if (time > cue.slides) {
    drawSlides(pen, stage, time)
    drawWant(pen, stage, time)
    drawAnswer(pen, stage, time)
  }
  const guides = during(time, 15.55, 15.7) * (1 - during(time, 16.2, 16.4))
  if (guides > 0) drawGuides(pen, stage, guides)
  drawSparks(pen, stage, time)
  const pose = poseAt(stage, time)
  hands.follow(pose, time)
  hands.drawBehind(pen, stage.inks.hands)
  drawAira(pen, pose, stage.inks.blue)
  hands.drawInFront(pen, stage.inks.hands)
  costume?.draw(pen, bodyOf(pose))
  drawHandAtWork(pen, stage, time)
}
