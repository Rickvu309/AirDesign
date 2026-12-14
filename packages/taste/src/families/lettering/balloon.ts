import { type Look, letteringFacts } from "./facts.js"
import { type BalloonStyle, type Fitted, fitLines, isBox, reachOf, shapeSizes } from "./fit.js"
import {
  type Body,
  type Box,
  type Outline,
  type Point,
  type Tail,
  boundsOf,
  brushed,
  bubbles,
  cloud,
  edgeToward,
  ellipse,
  grown,
  insideOf,
  isBand,
  minus,
  neck,
  radio,
  rectangle,
  shout,
  speech,
  tailOf,
  unitPath,
} from "./outline.js"

const { places } = letteringFacts

export type Stroke = {
  readonly name: string
  readonly d: string
  readonly bounds: Box
  readonly tip?: Point
  readonly fill?: "ink" | "paper" | "veil"
  readonly stroke?: "ink" | "paper"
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
  readonly least: number
  readonly caps?: boolean
}
export type Lettered =
  | { readonly strokes: readonly Stroke[]; readonly letters: readonly Letter[] }
  | { readonly refused: "box"; readonly need: Room }

type Room = { readonly w: number; readonly h: number }
type Paint = Omit<Stroke, "name" | "d" | "bounds" | "tip">

const skinOf = (style: BalloonStyle) => (style === "dark" ? "ink" : style === "caption" ? "veil" : "paper")

const edgeOf = (style: BalloonStyle) => (style === "dark" ? "paper" : "ink")

const clamp = (value: number, least: number, most: number) =>
  least > most ? (least + most) / 2 : Math.min(most, Math.max(least, value))

function ray(body: Body, mouth: Point, reach: number, room: Room, edge: number) {
  const base = edgeToward(body, mouth, reach)
  const length = Math.hypot(mouth[0] - base[0], mouth[1] - base[1])
  const unit: Point = length === 0 ? [0, 0] : [(mouth[0] - base[0]) / length, (mouth[1] - base[1]) / length]
  const limit = (from: number, delta: number, most: number) =>
    delta > 0 ? (most - edge - from) / delta : delta < 0 ? (edge - from) / delta : Infinity
  return {
    base,
    length,
    unit,
    room: Math.max(0, Math.min(limit(base[0], unit[0], room.w), limit(base[1], unit[1], room.h))),
  }
}

const gapTo = (body: Body, reach: number, mouth: Point, room: Room, edge: number) => {
  if (insideOf(grown(body, reach), mouth)) return -1
  const line = ray(body, mouth, reach, room, edge)
  return Math.min(line.length, line.room)
}

function tipOf(body: Body, mouth: Point, room: Room, size: number, reach: number, least: number, look: Look): Point {
  const { base, length, unit, room: inBox } = ray(body, mouth, reach, room, size * look.edge)
  const run = Math.min(Math.max(length - size * look.tailGap, size * least), inBox)
  return [base[0] + unit[0] * run, base[1] + unit[1] * run]
}

function aimOf(body: Body, mouth: Point, room: Room, size: number, scale: number, thought: boolean, look: Look) {
  const least = thought ? look.thoughtLeast : look.tailLeast
  const length = (tip: Point) => Math.hypot(...minus(tip, edgeToward(body, tip, scale)))
  const tip = tipOf(body, mouth, room, size, scale, least, look)
  if (!isBand(body) || length(tip) >= size * look.tailLeast) return tip
  const edge = size * look.edge
  const sign = mouth[0] < body.cx ? -1 : 1
  const reach = body.cx + sign * (body.rx + size * look.tailRoom)
  const side: Point = [clamp(reach, edge, room.w - edge), clamp(mouth[1], edge, room.h - edge)]
  const flick = tipOf(body, side, room, size, scale, least, look)
  const best = length(flick) > length(tip) ? flick : tip
  return length(best) < size * look.tailGap ? undefined : best
}

function insetToward(room: Room, mouth: Point | undefined, by: number, flat: boolean): Box {
  if (mouth === undefined || by === 0) return { x: 0, y: 0, w: room.w, h: room.h }
  const level = mouth[1] >= 0 && mouth[1] <= room.h
  const [dx, dy] = [flat && !level ? 0 : mouth[0] - room.w / 2, flat && level ? 0 : mouth[1] - room.h / 2]
  const length = Math.hypot(dx, dy) || 1
  const side = (along: number) => (Math.max(0, along) * by) / length
  return { x: side(-dx), y: side(-dy), w: room.w - side(-dx) - side(dx), h: room.h - side(-dy) - side(dy) }
}

const toward = (mouth: number | undefined, from: number, span: number, half: number) =>
  mouth === undefined || (mouth >= from && mouth <= from + span)
    ? from + span / 2
    : clamp(mouth, from + half, from + span - half)

const bandTail = (style: BalloonStyle, size: number, look: Look) =>
  size * look.tailLeast * (style === "thought" ? look.tailRoom : 1)

function band(fitted: Fitted, style: BalloonStyle, region: Box, mouth: Point | undefined, look: Look) {
  const out = (reachOf(style, look) - 1) * fitted.swell! + fitted.size * look.edge
  const run = fitted.run ?? 0
  const cap = fitted.rx - run
  const ry =
    mouth === undefined ? Math.max(fitted.ry, Math.min(region.h / 2 - out, fitted.rx * look.squashLeast)) : fitted.ry
  const grow = ry - fitted.ry
  const wide = Math.max(run, Math.min(region.w / 2 - out - cap - grow, run + ry * look.wideMost))
  const [ox, oy] = [wide + cap + grow + out, ry + out]
  const past = (reach: number, half: number) => Math.round(reach * places) > Math.round(half * places)
  if (past(ox, region.w / 2) || past(oy, region.h / 2)) return undefined
  const cramped = mouth !== undefined && region.h - 2 * oy < bandTail(style, fitted.size, look)
  const sign = mouth !== undefined && mouth[0] < region.x + region.w / 2 ? 1 : -1
  const away = clamp(
    (mouth?.[0] ?? 0) + sign * (fitted.size * look.tailRoom + ox),
    region.x + ox,
    region.x + region.w - ox,
  )
  return {
    cx: cramped ? away : toward(mouth?.[0], region.x, region.w, ox),
    cy: toward(mouth?.[1], region.y, region.h, oy),
    rx: wide + cap + grow,
    ry,
    shoulder: fitted.shoulder! + grow,
    full: fitted.full!,
    swell: fitted.swell!,
  }
}

function filling(fitted: Fitted, style: BalloonStyle, region: Box, mouth: Point | undefined, look: Look) {
  if (fitted.swell !== undefined) return band(fitted, style, region, mouth, look)
  const reach = reachOf(style, look)
  const edge = fitted.size * look.edge
  let [rx, ry] = [(region.w / 2 - edge) / reach, (region.h / 2 - edge) / reach]
  if (!isBox(style)) [rx, ry] = [Math.min(rx, ry * look.wideMost), Math.min(ry, rx * look.tallMost)]
  ;[rx, ry] = [Math.max(rx, fitted.rx), Math.max(ry, fitted.ry)]
  const [ox, oy] = [rx * reach + edge, ry * reach + edge]
  const past = (reach: number, half: number) => Math.round(reach * places) > Math.round(half * places)
  if (past(ox, region.w / 2) || past(oy, region.h / 2)) return undefined
  return { cx: toward(mouth?.[0], region.x, region.w, ox), cy: toward(mouth?.[1], region.y, region.h, oy), rx, ry }
}

type Found = { readonly made: readonly Body[]; readonly gap: number }

function scanned(
  room: Room,
  mouth: Point | undefined,
  size: number,
  style: BalloonStyle,
  look: Look,
  make: (region: Box) => readonly Body[] | undefined,
  flat = false,
) {
  const want = size * look.tailRoom
  const steps = flat ? Math.ceil(2 * want) : look.placeSteps
  let last: Found | undefined
  for (let step = 0; step <= steps; step++) {
    const made = make(insetToward(room, mouth, (2 * want * step) / steps, flat))
    if (made === undefined) return last
    const gap = mouth === undefined ? Infinity : gapTo(made[0]!, reachOf(style, look), mouth, room, size * look.edge)
    if (gap >= want) return { made, gap }
    if (last === undefined || gap > last.gap) last = { made, gap }
  }
  return last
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
  const talks = mouth !== undefined && !isBox(style) && !insideOf(grown(body, reach), mouth)
  const thought = style === "thought"
  const tip = talks ? aimOf(body, mouth, room, size, thought ? reach : 1, thought, look) : undefined
  const tail: Tail | undefined = tip === undefined || style === "thought" ? undefined : tailOf(body, tip, size, look)
  const paint = { fill: skinOf(style), stroke: edgeOf(style), width: weight } as const
  const outline = isBox(style)
    ? rectangle(body)
    : style === "shout"
      ? shout(body, tail, size, look)
      : style === "radio"
        ? radio(body, tail, size, look)
        : style === "thought"
          ? cloud(body, size, look)
          : speech(body, tail, look)
  const [floor, ink] = [body.cy + (fitted.lines.length * fitted.leading) / 2, { fill: "ink" } as const]
  const strokes = [
    ...(style === "speech" && isBand(body)
      ? [outlined(`${name} ink`, brushed(body, weight * look.brush, weight / 2, floor), ink)]
      : []),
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
  return scanned(room, mouth, first.size, style, look, (region) => {
    const k = Math.min(region.w / w, region.h / h)
    const [x, y] = [
      toward(mouth?.[0], region.x, region.w, (w * k) / 2),
      toward(mouth?.[1], region.y, region.h, (h * k) / 2),
    ]
    const move = ({ cx, cy, rx, ry }: Body): Body => ({
      cx: x + (cx - left - w / 2) * k,
      cy: y + (cy - top - h / 2) * k,
      rx: rx * k,
      ry: ry * k,
    })
    return k < 1 ? undefined : [move(a), move(b)]
  })
}

export function naturalSize({ text, then, size, style, tail, caps = false }: Ask, look: Look) {
  const open = { w: Infinity, h: Infinity }
  const [first, second] = [
    fitLines(text, size, style, open, look, false, caps),
    fitLines(then, size, style, open, look, false, caps),
  ]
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

function lettered(ask: Ask, room: Room, look: Look, strict: boolean, flat: boolean): Lettered | undefined {
  const { text, then, style, size } = ask
  const mouth = isBox(style) ? undefined : ask.tail
  const alone = then.trim() === ""
  if (flat && !alone) return undefined
  const [first, second] = [
    fitLines(text, size, style, room, look, flat, ask.caps),
    fitLines(then, size, style, room, look, false, ask.caps),
  ]
  if (first === undefined) return undefined
  const found = alone
    ? scanned(
        room,
        mouth,
        size,
        style,
        look,
        (region) => {
          const body = filling(first, style, region, mouth, look)
          return body && [body]
        },
        flat,
      )
    : second && placedPair(first, second, style, mouth, room, look)
  const need = flat ? bandTail(style, size, look) : size * look.tailLeast * look.tailRoom
  if (found === undefined || (strict && found.gap < need)) return undefined
  const [a, b] = found.made as [Body, Body]
  if (alone) {
    const { strokes, letter } = oneBalloon("Balloon", first, a, style, mouth, room, look)
    return { strokes, letters: [letter] }
  }
  const below = mouth !== undefined && mouth[1] > b.cy
  const one = oneBalloon("Balloon", first, a, style, below ? undefined : mouth, room, look)
  const two = oneBalloon("Balloon 2", second!, b, style, below ? mouth : undefined, room, look)
  const joint = neck(a, b, first.size, look)
  const weight = one.strokes[0]!.width!
  return {
    strokes: [
      ...one.strokes,
      ...two.strokes,
      outlined("Neck", joint.fill, { fill: skinOf(style) }),
      outlined("Neck edge", joint.sides, {
        stroke: edgeOf(style),
        width: weight,
        ...(style === "whisper" ? { dash: true } : {}),
      }),
    ],
    letters: [one.letter, two.letter],
  }
}

const leastBox = (ask: Ask, look: Look) => naturalSize({ ...ask, size: ask.least, tail: undefined }, look)

export function leastAt(ask: Ask, look: Look, width: number) {
  const sizes = shapeSizes(ask.text, ask.least, ask.style, look, false, ask.caps)
  if (ask.then.trim() !== "" || sizes.length === 0) return leastBox(ask, look)
  const w = Math.min(...sizes.map((each) => each.w))
  const bands = shapeSizes(ask.text, ask.least, ask.style, look, true, ask.caps)
  const within = [...sizes, ...bands].filter((each) => each.w <= Math.max(width, w))
  return { w: Math.ceil(w), h: Math.ceil(Math.min(...within.map((each) => each.h))) }
}

export function letterBalloon(ask: Ask, room: Room, look: Look): Lettered {
  const need = leastBox(ask, look)
  for (const strict of [true, false])
    for (const flat of [false, true])
      for (let size = ask.size; size >= ask.least; size--) {
        const got = lettered({ ...ask, size }, room, look, strict, flat)
        if (got !== undefined) return got
      }
  return { refused: "box", need }
}
