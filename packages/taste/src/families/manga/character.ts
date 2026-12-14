import art from "./art.json" with { type: "json" }
import { type Loft, bodyLofts, embody, shapedLoft, trimOf } from "./body.js"
import type { Clothes } from "./garments.js"
import { mangaFacts as f } from "./facts.js"
import { type HairInk, type HairStyle, drawHair } from "./hair.js"
import { type HandShape, drawHand } from "./hands.js"
import { type HeldName, gripOf, heldStrokes } from "./held.js"
import { type EyeStyle, type Expression, type Mark, drawHead } from "./head.js"
import { type Piece, type Stroke, inked, moved } from "./ink.js"
import { type OutfitName, dress, outfitOf } from "./outfits.js"
import { type PoseName, poses } from "./poses.js"
import { type Angles, type PoseJoint, type Side, builds, poseJoints, sides, skeletonOf } from "./skeleton.js"
import { type Flat, type Vec3, type View, apply, nearness, plus, project } from "./view.js"

export type BuildName = keyof typeof builds
export const buildNames = Object.keys(builds) as readonly BuildName[]
export const shots = ["hands", "face", "bust", "waist", "knees", "full"] as const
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
  readonly holding?: Partial<Readonly<Record<Side, HeldName>>>
}
export type Box = { readonly w: number; readonly h: number }
export type Fields = { readonly [key: string]: string | number | readonly number[] | Fields }

export const characterCaps = {
  layers: f.layers,
  heldLayers: f.heldLayers,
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

const loosened = ({ top, bottom }: Clothes, ease: number): Clothes => ({
  ...(top === undefined ? {} : { top: { ...top, ease: top.ease * ease } }),
  ...(bottom === undefined
    ? {}
    : { bottom: bottom.kind === "trousers" ? { ...bottom, ease: bottom.ease * ease } : bottom }),
})

export function figureOf(spec: CharacterSpec): {
  readonly pieces: readonly Piece[]
  readonly marks: Readonly<Record<string, Flat>>
} {
  const { look } = spec
  const build = builds[look.build]
  const preset = poses[spec.pose.name]
  const posture = build.posture as Angles
  const stooped = Object.fromEntries(
    poseJoints.map((joint) => {
      const [a, b] = [preset.joints[joint] ?? [0, 0, 0], posture[joint] ?? [0, 0, 0]]
      return [joint, [a[0] + b[0], a[1] + b[1], a[2] + b[2]] as const]
    }),
  )
  const angles: Angles = { ...stooped, ...spec.pose.joints }
  const holding = spec.holding ?? {}
  const gripped = Object.fromEntries(Object.keys(holding).map((side) => [side, "grip" as const]))
  const hands = { ...preset.hands, ...gripped, ...spec.pose.hands }
  const skeleton = skeletonOf(build, angles)
  const view: View = { ...spec.view, centre: skeleton.joints.chest.at }
  const outfit = outfitOf(look.outfit)
  const lofts: readonly Loft[] = [...bodyLofts, ...outfit.lofts].map((loft) => ({
    ...loft,
    paint: outfit.paint[loft.name] ?? loft.paint,
  }))
  const held: { readonly side: Side; readonly strokes: readonly Stroke[] }[] = []
  const pieces: Piece[] = lofts.map((loft) => {
    const widen = (build.widen as Readonly<Record<string, number>>)[loft.name.replace(/^(Left|Right) /, "")] ?? 1
    const shaped = shapedLoft(loft, skeleton, view, build.girth * widen * (outfit.widen[loft.name] ?? 1))
    const own = outfit.trims.filter((trim) => trim.on === loft.name).flatMap((trim) => trimOf(trim, skeleton, view))
    return { depth: shaped.depth, strokes: [shaped.stroke, ...own] }
  })
  const headView: View = {
    ...spec.view,
    turn: view.turn + sum(angles, chain, 1),
    tilt: view.tilt + sum(angles, chain, 0),
    lean: view.lean - sum(angles, chain, 2),
  }
  const head = skeleton.joints.head
  const centre: Vec3 = plus(head.at, apply(head.turn, asVec(art.rig.headCentre)))
  const [cx, cy, cz] = project(centre, view)
  const [, , backZ] = project(plus(centre, apply(head.turn, asVec(art.rig.headBack))), view)
  const at: Flat = [cx, cy]
  const near = nearness(centre, view)
  const local = (strokes: readonly Stroke[]) => strokes.map((stroke) => moved(stroke, { scale: near, at }))
  const face = drawHead(
    { eyes: look.eyes, expression: spec.expression, gaze: spec.gaze, marks: spec.marks, aged: build.aged },
    headView,
  )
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
    const wrist = skeleton.joints[`${side}Wrist`]
    const drawn = drawHand(hands[side], side, { wrist, size: build.hand, view })
    pieces.push({ ...drawn, depth: arm + f.smallest * f.middle, group })
  }
  const marks: Record<string, Flat> = { head: at }
  for (const side of sides)
    marks[`${side}Grip`] = gripOf(side, { wrist: skeleton.joints[`${side}Wrist`], hand: build.hand, view }).at
  const [left, right] = [marks.leftGrip!, marks.rightGrip!]
  const shared =
    holding.left !== undefined &&
    holding.left === holding.right &&
    Math.hypot(left[0] - right[0], left[1] - right[1]) < build.hand
  for (const side of sides) {
    const kind = holding[side]
    if (kind === undefined || (shared && side === "left")) continue
    held.push({
      side,
      strokes: heldStrokes(kind, side, { wrist: skeleton.joints[`${side}Wrist`], hand: build.hand, view }),
    })
  }
  for (const [name, joint] of Object.entries(skeleton.joints)) {
    const [jx, jy] = project(joint.at, view)
    marks[name] = [jx, jy]
  }
  const clothes = loosened(outfit.clothes, build.ease)
  const body = embody(dress(pieces, outfit, skeleton, view), skeleton, view, spec.light, clothes)
  const behindHand = (side: Side) =>
    (body.find(({ strokes }) => strokes.some(({ name }) => name === `${side === "left" ? "Left" : "Right"} palm`))
      ?.depth ?? 0) -
    f.smallest * f.thinnest
  return {
    pieces: [...body, ...held.map(({ side, strokes }) => ({ depth: behindHand(side), bare: true, strokes }))],
    marks,
  }
}

const pointsOf = (d: string): readonly Flat[] => {
  const numbers = d.match(/-?\d*\.?\d+(?:e-?\d+)?/g)?.map(Number) ?? []
  return Array.from({ length: Math.floor(numbers.length / 2) }, (_, i): Flat => [numbers[i * 2]!, numbers[i * 2 + 1]!])
}

type Framed = { readonly pieces: readonly Piece[]; readonly marks: Readonly<Record<string, Flat>> }

function frameOf({ pieces, marks }: Framed, shot: Shot, box: Box, held: readonly Side[]) {
  const points = pieces.flatMap(({ strokes }) => strokes.flatMap(({ d }) => pointsOf(d)))
  if (shot === "hands") {
    const [a, b] = (held.length === 0 ? sides : held).map((side) => marks[`${side}Grip`] ?? [0, 0])
    const [c, d] = [a!, b ?? a!]
    const [cx, cy] = [(c[0] + d[0]) * f.middle, (c[1] + d[1]) * f.middle]
    const reach = f.handsReach + Math.hypot(c[0] - d[0], c[1] - d[1]) * f.middle
    const scale = Math.min(box.w, box.h) / (reach * 2)
    return { scale, at: [box.w / 2 - scale * cx, box.h / 2 - scale * cy] as Flat }
  }
  const seen =
    shot === "full"
      ? points
      : pieces.filter(({ bare }) => bare !== true).flatMap(({ strokes }) => strokes.flatMap(({ d }) => pointsOf(d)))
  const top = Math.min(...seen.map(([, down]) => down)) - f.room
  const lowest = (...names: string[]) => Math.max(...names.map((name) => marks[name]?.[1] ?? -Infinity))
  const bottom = {
    face: (marks.head?.[1] ?? 0) + f.faceDrop,
    bust: lowest("chest") + f.bustDrop,
    waist: lowest("pelvis") + f.waistDrop,
    knees: lowest("leftKnee", "rightKnee") + f.kneeDrop,
    full: Math.max(...points.map(([, down]) => down)) + f.room,
  }[shot]
  const inside = seen.filter(([, down]) => down >= top && down <= bottom)
  const centre = marks.head?.[0] ?? 0
  const face = shot === "face"
  const least = face ? centre - f.faceReach : Math.min(...inside.map(([across]) => across)) - f.room
  const most = face ? centre + f.faceReach : Math.max(...inside.map(([across]) => across)) + f.room
  const scale = Math.min(box.h / (bottom - top), box.w / (most - least))
  const lift = shot === "full" ? box.h / 2 - (scale * (top + bottom)) / 2 : -scale * top
  return { scale, at: [box.w / 2 - (scale * (least + most)) / 2, lift] as Flat }
}

export function drawCharacter(spec: CharacterSpec, box: Box): readonly Stroke[] {
  const figure = figureOf(spec)
  const held = sides.filter((side) => spec.holding?.[side] !== undefined)
  const place = frameOf(figure, spec.shot, box, held)
  const line = Math.min(place.scale, frameOf(figure, "bust", box, held).scale)
  return inked(figure.pieces, { contour: f.contour, interior: f.interior }).map((stroke) =>
    moved(stroke, { ...place, line }),
  )
}
