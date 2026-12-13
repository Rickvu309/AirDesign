import art from "./art.json" with { type: "json" }
import { mangaFacts as f } from "./facts.js"
import { type Stroke, curve, hull, evened, inkLine, loop, taper } from "./ink.js"
import { type Flat, type Vec3, type View, apply, flat, turnOf } from "./view.js"

const head = art.head
type Face = (typeof head.expressions)["neutral"]
type Points = readonly (readonly number[])[]

export type Expression = keyof typeof head.expressions
export type EyeStyle = keyof typeof head.eyes
export const markNames = ["blush", "sweat", "anger"] as const
export type Mark = (typeof markNames)[number]
export const expressionNames = Object.keys(head.expressions) as readonly Expression[]
export const eyeStyles = Object.keys(head.eyes) as readonly EyeStyle[]

type HeadSpec = {
  readonly eyes: EyeStyle
  readonly expression: Expression
  readonly gaze: Flat
  readonly marks: readonly Mark[]
}
export type HeadArt = {
  readonly behind: readonly Stroke[]
  readonly face: readonly Stroke[]
  readonly front: readonly Stroke[]
}

const ring = (count: number) => Array.from({ length: count }, (_, i) => (i / count) * Math.PI * 2)
const vec = ([a = 0, b = 0, c = 0]: readonly number[]): Vec3 => [a, b, c]
const pair = ([a = 0, b = 0]: readonly number[]): Flat => [a, b]
const mirrored = ([a = 0, b = 0, c = 0]: readonly number[], side: number): Vec3 => [a * side, b, c]

function skullPoints(): readonly Vec3[] {
  const { rings, bands, bend, across, up, deep, lift, back } = head.cranium
  const cranium = ring(rings).flatMap((a) =>
    bands.map((b): Vec3 => {
      const c = Math.cos(b * bend)
      return [Math.cos(a) * across * c, lift + Math.sin(b * bend) * up, Math.sin(a) * deep * c + back]
    }),
  )
  return [...cranium, ...head.jaw.map(vec)]
}

type Placer = (centre: Vec3, squeeze: number) => (p: Flat) => Flat

function placerOf(view: View): Placer {
  const across = flat([1, 0, 0], view)
  const down = flat([0, -1, 0], view)
  const lateral = Math.hypot(...across) || 1
  const [ux, uy] = [across[0] / lateral, across[1] / lateral]
  return (centre, squeeze) => {
    const [cx, cy] = flat(centre, view)
    return ([u, v]) => [cx + ux * u * squeeze + down[0] * v, cy + uy * u * squeeze + down[1] * v]
  }
}

function eyeStrokes(face: Face, style: EyeStyle, gaze: Flat, side: number, at: (p: Flat) => Flat): readonly Stroke[] {
  const eye = head.eye
  const { span, rise, iris } = head.eyes[style]
  const tall = rise * face.open
  const lid = face.lid * tall
  const lean = side > 0 ? eye.nearLid : eye.farLid
  const lidLine = eye.lid.map(([u = 0, v = 0, share = 0], i) =>
    at([-side * u * span, v * tall + lid * (i === 2 ? lean : share)]),
  )
  const strokes: Stroke[] = [{ name: "Upper lid", d: taper(lidLine, eye.lidLines), fill: "ink" }]
  if (face.open > eye.shut) {
    const round = (span * iris) / 2
    const [gx, gy] = [gaze[0] * span * eye.gaze[0]!, gaze[1] * tall * eye.gaze[1]!]
    const reach = Math.min(round * eye.irisTall, tall * eye.irisCap)
    const pupil = ring(eye.ring).map((a): Flat =>
      at([gx + Math.cos(a) * round, gy + tall * eye.irisLift + Math.sin(a) * reach]),
    )
    const [sx = 0, sy = 0, sr = 0] = eye.shine
    const shine = ring(eye.shineRing).map((a): Flat =>
      at([gx + round * sx + Math.cos(a) * round * sr, gy + tall * sy + Math.sin(a) * round * sr]),
    )
    strokes.push({ name: "Iris", d: loop(pupil), fill: "ink" }, { name: "Shine", d: loop(shine), fill: "paper" })
  } else {
    const closed = eye.closed.map(([u = 0, v = 0]) => at([u * span, v * tall + (v > 0 ? eye.closedDrop : 0)]))
    strokes.push({ name: "Shut eye", d: taper(closed, eye.closedLines), fill: "ink" })
  }
  const lower = eye.lower.map(([u = 0, v = 0]) => at([side * u * span, v * tall]))
  strokes.push(inkLine("Lower lid", curve(lower), eye.lowerLine))
  const slope = Math.tan((face.brow * Math.PI) / f.halfTurn)
  const brow = eye.brow.map((u): Flat =>
    at([side * u * span, -tall * eye.browRise - eye.browUp - face.lift + u * span * slope]),
  )
  strokes.push({ name: "Brow", d: taper(side > 0 ? brow : brow.toReversed(), eye.browLines), fill: "ink" })
  return strokes
}

function mouthOf(kind: string, at: (p: Flat) => Flat): Stroke {
  const shapes: Readonly<Record<string, Points>> = head.mouth.shapes
  const points = (shapes[kind] ?? []).map((p) => at(pair(p)))
  if (head.mouth.open.includes(kind)) return { name: "Mouth", d: loop(points), fill: "ink" }
  return inkLine("Mouth", curve(points), head.mouth.line)
}

const lines = (name: string, strokes: readonly Points[], at: (p: Flat) => Flat, line: number): readonly Stroke[] =>
  strokes.map((points): Stroke => ({ name, d: curve(points.map((p) => at(pair(p)))), stroke: "ink", width: line }))

function markStrokes(shown: readonly Mark[], place: Placer, facing: (n: Vec3) => number): readonly Stroke[] {
  return shown.flatMap((mark): readonly Stroke[] => {
    if (mark === "blush") {
      const blush = head.blush
      return [1, -1].flatMap((side) =>
        facing(mirrored(blush.facing, side)) < blush.least
          ? []
          : lines("Blush", blush.strokes, place(mirrored(blush.at, side), 1), blush.line),
      )
    }
    if (mark === "sweat") {
      const at = place(vec(head.sweat.at), 1)
      const drop = loop(head.sweat.drop.map((p) => at(pair(p))))
      return [{ ...inkLine("Sweat", drop, head.sweat.line), fill: "paper" }]
    }
    return lines("Anger", head.anger.strokes, place(vec(head.anger.at), 1), head.anger.line)
  })
}

function earsOf(view: View, facing: (n: Vec3) => number): readonly Stroke[] {
  return [1, -1].flatMap((side): readonly Stroke[] => {
    if (facing([side, 0, 0]) < head.ear.least) return []
    const points = head.ear.points.map((p) => flat(mirrored(p, side), view))
    return [{ name: "Ear", d: loop(points), fill: "paper", stroke: "ink" }]
  })
}

export function drawHead({ eyes: style, expression, gaze, marks: shown }: HeadSpec, view: View): HeadArt {
  const face = head.expressions[expression]
  const turn = turnOf(view)
  const facing = (n: Vec3) => apply(turn, n)[2]
  const outline = evened(hull(skullPoints().map((p) => flat(p, view))))
  const place = placerOf(view)
  const strokes: Stroke[] = [{ name: "Head", d: loop(outline), fill: "paper", stroke: "ink" }]
  for (const side of [1, -1]) {
    const show = facing(mirrored(head.eye.facing, side))
    if (show < head.eye.least) continue
    const squeeze = Math.min(1, Math.pow(show, head.eye.squeeze))
    strokes.push(...eyeStrokes(face, style, gaze, side, place(mirrored(head.eye.at, side), squeeze)))
  }
  const front = facing([0, 0, 1])
  if (front > head.nose.least) {
    const squeeze = Math.max(head.nose.squeeze, front)
    const nose = place(vec(head.nose.at), squeeze)
    const tick = curve([nose(pair(head.nose.from)), nose(pair(head.nose.to))])
    strokes.push(inkLine("Nose", tick, head.nose.line))
    strokes.push(mouthOf(face.mouth, place(vec(head.mouth.at), squeeze)))
  }
  return { behind: earsOf(view, facing), face: [...strokes, ...markStrokes(shown, place, facing)], front: [] }
}
