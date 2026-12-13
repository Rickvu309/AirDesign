import art from "./art.json" with { type: "json" }
import { type Loft, bodyLofts, embody, shapedLoft, trimOf } from "./body.js"
import { mangaFacts as f } from "./facts.js"
import { type HairInk, type HairStyle, drawHair } from "./hair.js"
import { type HandShape, drawHand } from "./hands.js"
import { type EyeStyle, type Expression, type Mark, drawHead } from "./head.js"
import { type Piece, type Stroke, inked, moved } from "./ink.js"
import { type OutfitName, dress, outfitOf } from "./outfits.js"
import { type PoseName, poses } from "./poses.js"
import { type Angles, type PoseJoint, type Side, builds, sides, skeletonOf } from "./skeleton.js"
import { type Flat, type Vec3, type View, apply, plus, project } from "./view.js"

export type BuildName = keyof typeof builds
export const buildNames = Object.keys(builds) as readonly BuildName[]
export const shots = ["face", "bust", "waist", "knees", "full"] as const
export type Shot = (typeof shots)[number]

export type Look = {
  readonly build: BuildName
  readonly hair: HairStyle
  readonly eyes: EyeStyle
  readonly outfit: OutfitName
  readonly hairInk: HairInk
}
type PoseSpec = {
  readonly name: PoseName
  readonly joints: Angles
  readonly hands?: Partial<Readonly<Record<Side, HandShape>>>
}
export type CharacterSpec = {
  readonly look: Look
  readonly pose: PoseSpec
  readonly view: View
  readonly shot: Shot
  readonly expression: Expression
  readonly gaze: Flat
  readonly marks: readonly Mark[]
  readonly flow?: number
  readonly light?: number
}
export type Box = { readonly w: number; readonly h: number }
export type Fields = { readonly [key: string]: string | number | readonly number[] | Fields }

export const characterCaps = {
  layers: f.layers,
  joints: f.joints,
  angle: f.angle,
  flow: f.rightAngle,
  gaze: f.gaze,
  turn: f.turn,
  tilt: f.tilt,
  lean: f.lean,
  marks: f.marks,
  axes: f.axes,
}

const sum = (angles: Angles, joints: readonly PoseJoint[], axis: 0 | 1 | 2) =>
  joints.reduce((total, joint) => total + (angles[joint]?.[axis] ?? 0), 0)
const chain: readonly PoseJoint[] = ["pelvis", "spine", "chest", "neck", "head"]
const asVec = ([a = 0, b = 0, c = 0]: readonly number[]): Vec3 => [a, b, c]

export function figureOf(spec: CharacterSpec): {
  readonly pieces: readonly Piece[]
  readonly marks: Readonly<Record<string, Flat>>
} {
  const { look, view } = spec
  const build = builds[look.build]
  const preset = poses[spec.pose.name]
  const angles: Angles = { ...preset.joints, ...spec.pose.joints }
  const hands = { ...preset.hands, ...spec.pose.hands }
  const skeleton = skeletonOf(build, angles)
  const outfit = outfitOf(look.outfit)
  const lofts: readonly Loft[] = [...bodyLofts, ...outfit.lofts].map((loft) => ({
    ...loft,
    paint: outfit.paint[loft.name] ?? loft.paint,
  }))
  const pieces: Piece[] = lofts.map((loft) => {
    const shaped = shapedLoft(loft, skeleton, view, build.girth * (outfit.widen[loft.name] ?? 1))
    const own = outfit.trims.filter((trim) => trim.on === loft.name).flatMap((trim) => trimOf(trim, skeleton, view))
    return { depth: shaped.depth, strokes: [shaped.stroke, ...own] }
  })
  const headView: View = {
    ...view,
    turn: view.turn + sum(angles, chain, 1),
    tilt: view.tilt + sum(angles, chain, 0),
    lean: view.lean - sum(angles, chain, 2),
  }
  const head = skeleton.joints.head
  const centre: Vec3 = plus(head.at, apply(head.turn, asVec(art.rig.headCentre)))
  const [cx, cy, cz] = project(centre, view)
  const [, , backZ] = project(plus(centre, apply(head.turn, asVec(art.rig.headBack))), view)
  const at: Flat = [cx, cy]
  const local = (strokes: readonly Stroke[]) => strokes.map((stroke) => moved(stroke, { scale: 1, at }))
  const face = drawHead({ eyes: look.eyes, expression: spec.expression, gaze: spec.gaze, marks: spec.marks }, headView)
  const hair = drawHair(look.hair, look.hairInk, headView, spec.flow)
  pieces.push(
    { depth: cz + (backZ - cz) * f.backPart, strokes: local(hair.behind) },
    { depth: cz + f.headLead, strokes: local([...face.behind, ...face.face, ...hair.front, ...face.front]) },
  )
  const named = (name: string) => pieces.findIndex(({ strokes }) => strokes[0]?.name === name)
  const [skirt, waist] = [pieces[named("Skirt")], pieces[named("Waist")]]
  for (const side of sides) {
    const title = side === "left" ? "Left" : "Right"
    const [upper, fore] = [named(`${title} upper arm`), named(`${title} forearm`)]
    let arm = pieces[fore]!.depth
    if (skirt !== undefined && waist !== undefined && arm >= waist.depth && arm <= skirt.depth) {
      const lift = skirt.depth + f.smallest - arm
      pieces[fore] = { ...pieces[fore]!, depth: arm + lift }
      pieces[upper] = { ...pieces[upper]!, depth: pieces[upper]!.depth + lift }
      arm += lift
    }
    const group = `${title} arm`
    pieces[fore] = { ...pieces[fore]!, group }
    const drawn = drawHand(hands[side], side, { wrist: skeleton.joints[`${side}Wrist`], size: build.hand, view })
    pieces.push({ ...drawn, depth: arm + f.smallest * f.middle, group })
  }
  const marks: Record<string, Flat> = { head: at }
  for (const [name, joint] of Object.entries(skeleton.joints)) {
    const [jx, jy] = project(joint.at, view)
    marks[name] = [jx, jy]
  }
  return { pieces: embody(dress(pieces, outfit, skeleton, view), skeleton, view, spec.light, outfit.clothes), marks }
}

const pointsOf = (d: string): readonly Flat[] => {
  const numbers = d.match(/-?\d*\.?\d+(?:e-?\d+)?/g)?.map(Number) ?? []
  return Array.from({ length: Math.floor(numbers.length / 2) }, (_, i): Flat => [numbers[i * 2]!, numbers[i * 2 + 1]!])
}

function frameOf(pieces: readonly Piece[], marks: Readonly<Record<string, Flat>>, shot: Shot, box: Box) {
  const points = pieces.flatMap(({ strokes }) => strokes.flatMap(({ d }) => pointsOf(d)))
  const top = Math.min(...points.map(([, down]) => down)) - f.room
  const lowest = (...names: string[]) => Math.max(...names.map((name) => marks[name]?.[1] ?? -Infinity))
  const bottom = {
    face: (marks.head?.[1] ?? 0) + f.faceDrop,
    bust: lowest("chest") + f.bustDrop,
    waist: lowest("pelvis") + f.waistDrop,
    knees: lowest("leftKnee", "rightKnee") + f.kneeDrop,
    full: Math.max(...points.map(([, down]) => down)) + f.room,
  }[shot]
  const inside = points.filter(([, down]) => down >= top && down <= bottom)
  const centre = marks.head?.[0] ?? 0
  const face = shot === "face"
  const least = face ? centre - f.faceReach : Math.min(...inside.map(([across]) => across)) - f.room
  const most = face ? centre + f.faceReach : Math.max(...inside.map(([across]) => across)) + f.room
  const scale = Math.min(box.h / (bottom - top), box.w / (most - least))
  const lift = shot === "full" ? box.h / 2 - (scale * (top + bottom)) / 2 : -scale * top
  return { scale, at: [box.w / 2 - (scale * (least + most)) / 2, lift] as Flat }
}

export function drawCharacter(spec: CharacterSpec, box: Box): readonly Stroke[] {
  const { pieces, marks } = figureOf(spec)
  const place = frameOf(pieces, marks, spec.shot, box)
  return inked(pieces, { contour: f.contour, interior: f.interior }).map((stroke) => moved(stroke, place))
}
