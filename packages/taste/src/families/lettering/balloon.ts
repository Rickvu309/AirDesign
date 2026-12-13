import type { Look } from "./facts.js"
import { type BalloonStyle, type Fitted, charactersThatFit, fitLines, isBox, reachOf } from "./fit.js"
import {
  type Body,
  type Box,
  type Outline,
  type Point,
  type Tail,
  boundsOf,
  bubbles,
  cloud,
  edgeToward,
  ellipse,
  neck,
  radio,
  rectangle,
  shout,
  speech,
  tailOf,
  unitPath,
} from "./outline.js"

export type Stroke = {
  readonly name: string
  readonly d: string
  readonly bounds: Box
  readonly tip?: Point
  readonly fill?: "ink" | "paper"
  readonly stroke?: "ink"
  readonly width?: number
  readonly dash?: true
}
export type Letter = Fitted & { readonly on: string; readonly rect: Box }
export type Ask = {
  readonly text: string
  readonly then: string
  readonly style: BalloonStyle
  readonly tail: Point | undefined
  readonly size: number
}
export type Lettered =
  | { readonly strokes: readonly Stroke[]; readonly letters: readonly Letter[] }
  | { readonly refused: "text" | "then"; readonly fits: number; readonly of: number }

type Room = { readonly w: number; readonly h: number }
type Paint = Omit<Stroke, "name" | "d" | "bounds" | "tip">

const clamp = (value: number, least: number, most: number) =>
  least > most ? (least + most) / 2 : Math.min(most, Math.max(least, value))

const inside = ({ cx, cy, rx, ry }: Body, [x, y]: Point) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1

const wanted = (base: Point, mouth: Point, look: Look): Point => [
  base[0] + (mouth[0] - base[0]) * look.tailShare,
  base[1] + (mouth[1] - base[1]) * look.tailShare,
]

function tipOf(body: Body, mouth: Point, room: Room, size: number, reach: number, least: number, look: Look): Point {
  const edge = size * look.edge
  const base = edgeToward(body, mouth, reach)
  const goal = wanted(base, mouth, look)
  const length = Math.hypot(goal[0] - base[0], goal[1] - base[1])
  if (length === 0) return base
  const run = Math.min(Math.max(length, size * least), size * look.tailMost)
  const [dx, dy] = [((goal[0] - base[0]) / length) * run, ((goal[1] - base[1]) / length) * run]
  const limit = (from: number, delta: number, most: number) =>
    delta > 0 ? (most - edge - from) / delta : delta < 0 ? (edge - from) / delta : 1
  const share = Math.max(0, Math.min(1, limit(base[0], dx, room.w), limit(base[1], dy, room.h)))
  return [base[0] + dx * share, base[1] + dy * share]
}

function placed(fitted: Fitted, style: BalloonStyle, mouth: Point | undefined, room: Room, look: Look): Body {
  const reach = reachOf(style, look)
  const edge = fitted.size * look.edge
  const [ox, oy] = [fitted.rx * reach + edge, fitted.ry * reach + edge]
  let body = { cx: room.w / 2, cy: room.h / 2, rx: fitted.rx, ry: fitted.ry }
  if (mouth === undefined || isBox(style)) return body
  const least = fitted.size * look.tailLeast
  const over = (value: number, most: number) =>
    value > most - edge ? value - (most - edge) : value < edge ? value - edge : 0
  for (let step = 0; step < look.placeSteps; step++) {
    const base = edgeToward(body, mouth, reach)
    const goal = wanted(base, mouth, look)
    const pushX = Math.abs(goal[0] - base[0]) < least ? 0 : over(goal[0], room.w)
    const pushY = Math.abs(goal[1] - base[1]) < least ? 0 : over(goal[1], room.h)
    body = { ...body, cx: clamp(body.cx - pushX, ox, room.w - ox), cy: clamp(body.cy - pushY, oy, room.h - oy) }
  }
  return body
}

function textRect(body: Body, fitted: Fitted, look: Look): Box {
  const w = Math.max(...fitted.widths) + fitted.size * look.slack * 2
  const h = Math.max(fitted.lines.length * fitted.leading, 2 * body.ry * look.textHeight)
  return { x: body.cx - w / 2, y: body.cy - h / 2, w, h }
}

const outlined = (name: string, outline: Outline, paint: Paint, tip?: Point): Stroke => {
  const bounds = boundsOf(outline)
  return { name, d: unitPath(outline.commands, bounds), bounds, ...paint, ...(tip === undefined ? {} : { tip }) }
}

function oneBalloon(
  name: string,
  fitted: Fitted,
  body: Body,
  style: BalloonStyle,
  mouth: Point | undefined,
  room: Room,
  look: Look,
) {
  const size = fitted.size
  const weight = size * (style === "shout" ? look.heavy : look.thin)
  const reach = reachOf(style, look)
  const talks =
    mouth !== undefined && !isBox(style) && !inside({ ...body, rx: body.rx * reach, ry: body.ry * reach }, mouth)
  const thought = style === "thought"
  const tip = talks
    ? tipOf(body, mouth, room, size, thought ? reach : 1, thought ? look.thoughtLeast : look.tailLeast, look)
    : undefined
  const tail: Tail | undefined = tip === undefined || style === "thought" ? undefined : tailOf(body, tip, size, look)
  const paint = { fill: "paper", stroke: "ink", width: weight } as const
  const outline =
    style === "narration"
      ? rectangle(body)
      : style === "shout"
        ? shout(body, tail, size, look)
        : style === "radio"
          ? radio(body, tail, size, look)
          : style === "thought"
            ? cloud(body, size, look)
            : speech(body, tail, look)
  const strokes = [
    outlined(
      name,
      outline,
      style === "whisper" ? { ...paint, width: weight * look.whisper, dash: true } : paint,
      tail?.tip,
    ),
    ...(style === "thought" && tip !== undefined
      ? bubbles(body, tip, size, look).map((bubble, index) =>
          outlined(`${name} bubble ${String(index + 1)}`, ellipse(bubble), paint),
        )
      : []),
  ]
  return { strokes, letter: { on: name, ...fitted, rect: textRect(body, fitted, look) } }
}

const radiusToward = ({ rx, ry }: Body, [dx, dy]: Point) => {
  const length = Math.hypot(dx, dy)
  return length === 0 ? 0 : 1 / Math.hypot(dx / length / rx, dy / length / ry)
}

function pairOf(first: Fitted, second: Fitted, style: BalloonStyle, side: number, look: Look) {
  const reach = reachOf(style, look)
  const a = { cx: 0, cy: 0, rx: first.rx, ry: first.ry }
  const outer = (body: Body) => ({ ...body, rx: body.rx * reach, ry: body.ry * reach })
  let b = { cx: side * first.rx * look.pairShift, cy: 0, rx: second.rx, ry: second.ry }
  const step = first.size * look.pairStep
  const gapOf = (body: Body) => {
    const toward: Point = [body.cx - a.cx, body.cy - a.cy]
    return Math.hypot(...toward) - radiusToward(outer(a), toward) - radiusToward(outer(body), toward)
  }
  while (gapOf(b) < first.size * look.pairGap) b = { ...b, cy: b.cy + step }
  const edge = first.size * look.edge
  const left = Math.min(a.cx - a.rx * reach, b.cx - b.rx * reach) - edge
  const top = a.cy - a.ry * reach - edge
  return {
    a,
    b,
    left,
    top,
    w: Math.max(a.cx + a.rx * reach, b.cx + b.rx * reach) + edge - left,
    h: b.cy + b.ry * reach + edge - top,
  }
}

function placedPair(
  first: Fitted,
  second: Fitted,
  style: BalloonStyle,
  mouth: Point | undefined,
  room: Room,
  look: Look,
) {
  const side = mouth !== undefined && mouth[0] > room.w / 2 ? -1 : 1
  const { a, b, left, top, w, h } = pairOf(first, second, style, side, look)
  if (w > room.w || h > room.h) return undefined
  const [dx, dy] = [(room.w - w) / 2 - left, (room.h - h) / 2 - top]
  const move = (body: Body): Body => ({ ...body, cx: body.cx + dx, cy: body.cy + dy })
  return [move(a), move(b)] as const
}

export function naturalSize({ text, then, size, style, tail }: Ask, look: Look) {
  const open = { w: Infinity, h: Infinity }
  const [first, second] = [fitLines(text, size, style, open, look), fitLines(then, size, style, open, look)]
  if (first === undefined) return { w: 0, h: 0 }
  const reach = reachOf(style, look)
  const edge = size * look.edge
  const spare = tail === undefined || isBox(style) ? 0 : 2 * size * look.tailRoom
  const body =
    then.trim() === "" || second === undefined
      ? { w: 2 * (first.rx * reach + edge), h: 2 * (first.ry * reach + edge) }
      : pairOf(first, second, style, 1, look)
  return { w: Math.ceil(body.w + spare), h: Math.ceil(body.h + spare) }
}

function refusal(field: "text" | "then", words: string, ask: Ask, room: Room, look: Look): Lettered {
  return {
    refused: field,
    fits: charactersThatFit(words, ask.size, ask.style, room, look),
    of: [...words.trim()].length,
  }
}

export function letterBalloon(ask: Ask, room: Room, look: Look): Lettered {
  const { text, then, style, tail: mouth, size } = ask
  const first = fitLines(text, size, style, room, look)
  if (first === undefined) return refusal("text", text, ask, room, look)
  if (then.trim() === "") {
    const body = placed(first, style, mouth, room, look)
    const { strokes, letter } = oneBalloon("Balloon", first, body, style, mouth, room, look)
    return { strokes, letters: [letter] }
  }
  const second = fitLines(then, size, style, room, look)
  if (second === undefined) return refusal("then", then, ask, room, look)
  const pair = placedPair(first, second, style, mouth, room, look)
  if (pair === undefined)
    return refusal("then", then, ask, { w: room.w, h: room.h - 2 * first.ry * reachOf(style, look) }, look)
  const [a, b] = pair
  const one = oneBalloon("Balloon", first, a, style, mouth, room, look)
  const two = oneBalloon("Balloon 2", second, b, style, undefined, room, look)
  const joint = neck(a, b, size, look)
  const weight = one.strokes[0]!.width!
  return {
    strokes: [
      ...one.strokes,
      ...two.strokes,
      outlined("Neck", joint.fill, { fill: "paper" }),
      outlined("Neck edge", joint.sides, {
        stroke: "ink",
        width: weight,
        ...(style === "whisper" ? { dash: true } : {}),
      }),
    ],
    letters: [one.letter, two.letter],
  }
}
