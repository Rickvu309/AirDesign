import { shapes as reactions } from "../effects/index.js"
import { type FaceName, faceOf, faceOutline, facePoint, faceSpacing, hollowCheek } from "./face.js"
import art from "./face.json" with { type: "json" }
import { eye, openEye, eyebrow, warp } from "./eyes.js"
import { mangaFacts as facts } from "./facts.js"
import { aged, ear, earBowl, extras, mouths, line, fill } from "./head-art.js"
import { clamp, headFrame, landmarkAt, mix } from "./head-view.js"
import { type Stroke, placed } from "./ink.js"
import type { Flat, View } from "./view.js"

const {
  acting,
  styles,
  pens,
  landmarks,
  silhouette: { front, quarter, edge, profile, rear, back },
  turn: angles,
} = art
const marks = ["blush", "sweat", "anger", "vein", "tears", "gloom"] as const

export type Expression = keyof typeof acting
export type EyeStyle = keyof typeof styles
export type Mark = (typeof marks)[number]
export const expressionNames = Object.keys(acting) as readonly Expression[]
export const eyeStyles = Object.keys(styles) as readonly EyeStyle[]
export const markNames: readonly Mark[] = marks

type HeadSpec = {
  readonly eyes: EyeStyle
  readonly expression: Expression
  readonly gaze: Flat
  readonly marks: readonly Mark[]
  readonly aged?: boolean
  readonly face?: FaceName
}
export type HeadArt = {
  readonly behind: readonly Stroke[]
  readonly face: readonly Stroke[]
  readonly front: readonly Stroke[]
}

function silhouette(turn: number) {
  const keys: readonly [number, string][] = [
    [0, front],
    [art.quarter, quarter],
    [art.edge, edge],
    [facts.rightAngle, profile],
    [angles.noseEnd, rear],
    [angles.back, back],
  ]
  const index = keys.findIndex(([angle]) => angle >= turn)
  if (index <= 0) return turn === 0 ? front : back
  const [start, from] = keys[index - 1]!
  const [end, to] = keys[index]!
  const t = (turn - start) / (end - start)
  const target = to.match(/-?[.0-9]+/g)!.map(Number)
  let i = 0
  return warp(from, (x, y) => [mix(x, target[i++]!, t), mix(y, target[i++]!, t)])
}

function reaction(kind: "blush" | "tears" | "sweat" | "vein"): Stroke[] {
  const { across, rise, span } = art.marks[kind]
  const mark = reactions[kind]!
  const scale = span / mark.box[0]
  return mark.draw({}).map(({ name, d, stroke, width, fill }) => ({
    name,
    d: warp(d, (x, y) => [across + x * scale, rise + y * scale], facts.thousandths * facts.hundredths),
    ...(fill && { fill }),
    ...((stroke === "paper" || stroke === "ink") && { stroke }),
    ...(width !== undefined && { width: width * scale }),
  }))
}

const mouthOf = (expression: Expression) => mouths[expression]

export const faceArt = { art, ear, extras, mouthOf, silhouette, landmarkAt, eye, eyebrow, openEye, warp }

export function drawHead(
  { eyes, expression, gaze, marks: shown, aged: old = false, face: faceName }: HeadSpec,
  view: View,
): HeadArt {
  const { jaw: bone, eye: lens, mouth: lips, nose: bridge } = art
  const look = faceOf(faceName)
  const { turn, side, nod, pitch, landmark, ear: near, farEar } = headFrame(view)
  const roll = placed({ at: [0, 0], scale: 1, angle: view.lean + side * nod, flip: side < 0 })
  const squash = Math.sqrt(1 - pitch * pitch)
  const behind: Stroke[] = []
  const face: Stroke[] = []
  const over: Stroke[] = []
  const place = (s: Stroke, at: (x: number, y: number) => Flat, scale = 1): Stroke => ({
    ...s,
    d: warp(s.d, (x, y) => roll(at(x, y))),
    ...(s.width === undefined ? {} : { width: Math.max(pens.minimum, s.width * scale) }),
  })
  const chin = landmark(landmarks.chin)
  const warpFace = (x: number, y: number) => facePoint(x, y, look, chin, turn)
  const jaw = (x: number, y: number): Flat => {
    const [fx, fy] = warpFace(x, y)
    const depth =
      clamp((fy + bone.temple) / bone.rise) *
      (pitch > 0 ? bone.chinDown : bone.chinUp) *
      Math.max(0, 1 - Math.abs(fx - chin) * bone.taper)
    return [fx, fy * (fy < 0 ? 1 : squash) + depth * pitch - Math.max(0, pitch) * Math.max(0, fy) * bone.tuck]
  }
  const outline = silhouette(turn)
  const shaped = look.jaw !== 0 || look.cheek !== 0 || look.chin !== 0 || look.taper !== 0
  const skull = fill(
    "Head",
    shaped
      ? faceOutline(outline, turn, (x, y) => roll(jaw(x, y)))
      : warp(outline, (x, y) => roll(jaw(x, y)), facts.thousandths * facts.hundredths),
    "paper",
  )
  face.push(skull)
  if (turn < angles.nearEnd && look.jaw > bone.jawMark) {
    face.push(
      place(
        fill("Jaw shadow", "M-.22 .42Q-.08 .48 .02 .5Q.14 .48 .2 .42Q.06 .46 .0 .46Q-.1 .46 -.22 .42Z", "tone"),
        jaw,
      ),
    )
  }
  if (pitch < -bone.underside) {
    const from = outline.indexOf("L")
    const cheek = outline.slice(0, from).split(" ").slice(-2).join(" ")
    const edge = outline.slice(from, outline.indexOf("L", from + 1))
    const under = `M${cheek}${edge}Q${String(chin)} ${String(bone.under + pitch * bone.expose)} ${cheek}Z`
    face.push(place(fill("Under chin", under, "tone"), jaw))
  }
  face.push(line("Jaw", skull.d, pens.jaw))
  const atBack = turn > facts.halfTurn - angles.farEar
  for (const far of [false, true]) {
    if (far && turn >= angles.farEar && !atBack) continue
    const [cx, cy] = warpFace(...(far ? farEar : near))
    const width =
      (far ? -1 : 1) * (atBack ? -1 : 1) * (far ? 1 - Math.min(turn, facts.halfTurn - turn) / angles.earTaper : 1)
    const group = atBack || (far && turn >= angles.earBehind) ? behind : face
    const earScale = art.ear.scale
    const atEar = (x: number, y: number): Flat => [cx + width * x * earScale, cy + y * earScale]
    for (const s of atBack ? ear.slice(0, 1) : ear) group.push(place(s, atEar))
    if (!atBack && turn > facts.rightAngle) group.push(place(earBowl, atEar))
  }
  if (turn >= angles.nearEnd) return { behind, face, front: over }
  const retreat = clamp((turn - facts.rightAngle) / (angles.nearEnd - facts.rightAngle))
  const eyeDepth = pitch > 0 ? lens.down : lens.depth
  const [nearX, farX] = faceSpacing(landmark(landmarks.near), landmark(landmarks.far), look.spacing)
  const unit = lens.unit * look.eye
  const atEye = (far: boolean) => {
    const cx0 = far ? farX : nearX + lens.retreat * retreat
    const w = far
      ? -landmark(landmarks.farSpan) * (1 - clamp((turn - art.edge) / (angles.eyeEnd - art.edge)))
      : landmark(landmarks.nearSpan) * (1 - retreat)
    const [cx, cyBase] = warpFace(cx0, lens.rise + look.feature)
    const cy = cyBase * squash + pitch * (far ? eyeDepth - turn * lens.recede : eyeDepth)
    return (x: number, y: number): Flat => [
      cx + unit * w * x,
      cy +
        unit *
          Math.max(lens.squash, squash) *
          (y - Math.max(0, y - lens.cheek) * Math.max(0, pitch) * lens.compression),
    ]
  }
  const eyesVisible = turn < angles.eyeEnd ? [false, true] : [false]
  if (shown.includes("gloom")) {
    for (const far of eyesVisible) face.push(place(fill("gloom", art.marks.gloom, "tone"), atEye(far)))
  }
  const sets = eyesVisible.map((far) => {
    const direction = side * (far ? -1 : 1)
    const gazeLook: Flat = [direction * gaze[0], gaze[1]]
    return eye(eyes, expression, gazeLook, direction, expression === "smug" && far, false, {
      ...look.brow,
      lash: look.lash,
    }).map((s) => (s.d ? place(s, atEye(far), unit) : s))
  })
  for (const i of sets[0]!.keys()) {
    for (const set of sets) if (set[i]!.d) face.push(set[i]!)
  }
  const cheeks = (strokes: readonly Stroke[], single: boolean) => {
    for (const stroke of strokes) {
      for (const far of eyesVisible) {
        if (far && (single || turn > angles.farCheekEnd)) continue
        face.push(place(stroke, atEye(far), unit))
      }
    }
  }
  if (old) cheeks(aged, false)
  if (look.hollow === 1) for (const stroke of hollowCheek) face.push(place(stroke, jaw))
  if (Object.hasOwn(extras, expression)) cheeks(extras[expression as keyof typeof extras], expression === "scared")
  for (const kind of ["blush", "tears", "sweat"] as const) {
    if (!shown.includes(kind)) continue
    if (
      (kind === "tears" && expression === "cry") ||
      (kind === "sweat" && expression === "scared") ||
      (kind === "blush" && expression === "embarrassed")
    )
      continue
    cheeks(reaction(kind), kind === "sweat")
  }
  if (shown.includes("vein") || shown.includes("anger")) {
    for (const stroke of reaction("vein")) over.push(place(stroke, jaw))
  }
  const nx = landmark(landmarks.nose)
  const nose = (x: number, y: number): Flat => {
    const [fx, fy] = warpFace(nx + x, y + look.feature)
    return [
      fx,
      (fy + (bridge.lift - fy) * Math.max(0, pitch) * bridge.shorten) * squash +
        (pitch > 0 ? bridge.down : bridge.depth) * pitch,
    ]
  }
  const drawnNose = bridge.kinds[look.nose]
  if (pitch < -bone.underside && turn < angles.shadowEnd) {
    face.push(place(fill("Nose plane", bridge.underside, "tone"), nose), place(fill("Nostrils", bridge.holes), nose))
  } else if (turn < angles.shadowEnd) {
    face.push(place(fill("Nose shadow", turn < angles.bridge ? drawnNose.shadow : drawnNose.side, "tone"), nose))
    face.push(place(line("Nose", drawnNose.bridge, pens.detail), nose))
    face.push(place(fill("Nostril", drawnNose.nostril), nose))
  } else if (turn < angles.nostrilEnd) {
    face.push(place(line("Nose", drawnNose.bridge, pens.detail), nose))
    face.push(place(fill("Nostril", drawnNose.nostril), nose))
  }
  if (turn < angles.mouthEnd) {
    const mx = landmark(landmarks.mouth) + lips.retreat * retreat
    const w =
      (1 - Math.max(0, pitch) * lips.narrow) *
      landmark(landmarks.mouthSpan) *
      look.mouth *
      (1 - clamp((turn - facts.rightAngle) / (angles.mouthEnd - facts.rightAngle)))
    const q = clamp(turn / art.quarter)
    const mouth = (x: number, y: number): Flat => {
      const localX = mx + lens.unit * w * (x + q * (lips.shift - lips.curve * x * x))
      const localY =
        lips.rise +
        look.feature +
        lens.unit * (y * look.lip + q * lips.slant * x) * (1 - lips.compression * Math.max(0, pitch))
      const [fx, fy] = warpFace(localX, localY)
      return [fx, fy * squash + (pitch > 0 ? lips.down : lips.depth) * pitch]
    }
    for (const s of mouthOf(expression)) face.push(place(s, mouth, lens.unit))
  }
  return { behind, face, front: over }
}
