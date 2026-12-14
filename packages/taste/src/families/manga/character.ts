import art from "./art.json" with { type: "json" }
import { type Loft, bodyLofts, embody, shapedLoft, trimOf } from "./body.js"
import type { Clothes } from "./garments.js"
import { mangaFacts as f } from "./facts.js"
import { type HairInk, type HairStyle, type Headwear, drawHair } from "./hair.js"
import { type HandShape, drawHand } from "./hands.js"
import { type HeldName, bladeOf, gripAt, gripOf, heldStrokes, raiseOf } from "./held.js"
import { type EyeStyle, type Expression, type Mark, drawHead } from "./head.js"
import { type Piece, type Stroke, inked, moved } from "./ink.js"
import { type OutfitName, dress, outfitOf } from "./outfits.js"
import { type Partner, type PoseName, bladeFor, poses, thingOf } from "./poses.js"
import {
  type Angles,
  type Joint,
  type PoseJoint,
  type Side,
  type Skeleton,
  builds,
  poseJoints,
  sides,
  skeletonOf,
} from "./skeleton.js"
import { type Act, type ThingName, drawThing, partnerLook } from "./things.js"
import { type Flat, type Vec3, type View, about, apply, flat, nearness, plus, project, scaled } from "./view.js"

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
  readonly headwear?: Headwear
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
  readonly with?: ThingName | "none"
  readonly partner?: Partial<Look>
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

export function characterCap(spec: CharacterSpec): number {
  const preset = poses[spec.pose.name]
  const thing = thingOf(spec.pose.name, spec.with)
  const armed = bladeFor(spec.pose.name, thing) === undefined ? 0 : 2
  const held = Object.keys({ ...preset.holding, ...spec.holding }).length + armed
  const extra = thing === undefined ? 0 : preset.partner === undefined ? f.thingLayers : f.layers
  return f.layers + f.heldLayers * held + extra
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

type Figure = { readonly pieces: readonly Piece[]; readonly marks: Readonly<Record<string, Flat>> }

function posed(spec: CharacterSpec) {
  const build = builds[spec.look.build]
  const preset = poses[spec.pose.name]
  const thing = thingOf(spec.pose.name, spec.with)
  const fit = thing === undefined ? {} : (preset.fits?.[thing]?.joints ?? {})
  const posture = build.posture as Angles
  const stooped = Object.fromEntries(
    poseJoints.map((joint) => {
      const [a, b] = [preset.joints[joint] ?? [0, 0, 0], posture[joint] ?? [0, 0, 0]]
      return [joint, [a[0] + b[0], a[1] + b[1], a[2] + b[2]] as const]
    }),
  )
  const given: Angles = { ...stooped, ...fit, ...spec.pose.joints }
  const shaped = { ...preset.hands, ...spec.pose.hands }
  const holding: Held = { ...preset.holding, ...armed(bladeFor(spec.pose.name, thing), shaped), ...spec.holding }
  const gripped = Object.fromEntries(Object.keys(holding).map((side) => [side, "grip" as const]))
  const hands = { ...shaped, ...gripped, ...spec.pose.hands }
  const hanging = skeletonOf(build, given)
  const angles: Angles = { ...given, ...raised(holding, hanging, spec.pose.joints) }
  return { build, preset, thing, holding, hands, angles, skeleton: skeletonOf(build, angles) }
}

type Held = Partial<Record<Side, HeldName>>

const armed = (blade: HeldName | undefined, hands: Partial<Readonly<Record<Side, HandShape>>>): Held =>
  blade === undefined ? {} : { right: blade, ...(hands.left === "grip" ? { left: blade } : {}) }

function raised(holding: Held, skeleton: Skeleton, asked: Angles): Angles {
  if (holding.left !== undefined && holding.left === holding.right) return {}
  return Object.fromEntries(
    sides.flatMap((side) => {
      const kind = holding[side]
      const raise = kind === undefined ? undefined : raiseOf(kind)
      const { joints } = skeleton
      if (raise === undefined || asked[`${side}Shoulder`] !== undefined || asked[`${side}Elbow`] !== undefined)
        return []
      if (joints[`${side}Wrist`].at[1] >= joints.chest.at[1]) return []
      return [
        [`${side}Shoulder`, raise[0]],
        [`${side}Elbow`, raise[1]],
      ]
    }),
  )
}

const pointOf = (skeleton: Skeleton, name: string, view: View): Vec3 => {
  const side = sides.find((each) => name === `${each}Grip`)
  if (side === undefined) return skeleton.joints[name as Joint].at
  return gripAt(side, { wrist: skeleton.joints[`${side}Wrist`], hand: skeleton.build.hand, view })
}

const still = Object.fromEntries(poseJoints.map((joint) => [joint, [0, 0, 0] as const]))
function mirrored(angles: Angles): Angles {
  return Object.fromEntries(
    Object.entries({ ...still, ...angles }).map(([joint, [x, y, z]]) => {
      const side = sides.find((each) => joint.startsWith(each))
      if (side === undefined) return [joint, [x, -y, -z]]
      return [`${side === "left" ? "right" : "left"}${joint.slice(side.length)}`, [x, y, z]]
    }),
  )
}

type Blade = { readonly at: Vec3; readonly toward: Vec3; readonly reach: number }

function crossed(main: Blade, other: Blade, rise: number): Vec3 {
  if (Math.abs(other.toward[1]) >= Math.abs(main.toward[1])) {
    const p = plus(main.at, scaled(main.toward, main.reach))
    const q = plus(other.at, scaled(other.toward, (p[1] - rise - other.at[1]) / other.toward[1]))
    return [p[0] - q[0], rise, p[2] - q[2]]
  }
  const q = plus(other.at, scaled(other.toward, other.reach))
  const p = plus(main.at, scaled(main.toward, (q[1] + rise - main.at[1]) / main.toward[1]))
  return [p[0] - q[0], rise, p[2] - q[2]]
}

function partnerOf(spec: CharacterSpec, partner: Partner, main: Skeleton, view: View): Figure {
  const name = (partner.pose ?? spec.pose.name) as PoseName
  const preset = poses[name]
  const look = { ...spec.look, ...partnerLook, build: partner.build ?? spec.look.build, ...spec.partner } as Look
  const joints = partner.joints ?? (partner.mirror === true ? mirrored(preset.joints) : preset.joints)
  const hands =
    partner.hands ?? (partner.mirror === true ? { left: preset.hands.right, right: preset.hands.left } : preset.hands)
  const own: CharacterSpec = {
    ...spec,
    look,
    pose: { name, joints: { ...still, ...joints }, hands },
    view: { ...spec.view, turn: spec.view.turn + partner.turn },
    holding: armed(bladeFor(spec.pose.name, thingOf(spec.pose.name, spec.with)), hands),
    with: "none",
  }
  const { skeleton } = posed(own)
  const turn = about.y(partner.turn)
  const [ox = 0, oy = 0, oz = 0] = partner.shift
  const lowest = ({ joints }: Skeleton) => Math.min(joints.leftToe.at[1], joints.rightToe.at[1])
  const blade = own.holding?.right
  const bladed = (skeleton: Skeleton, side: string, view: View) =>
    blade === undefined
      ? undefined
      : bladeOf(blade, side as Side, {
          wrist: skeleton.joints[`${side as Side}Wrist`],
          hand: skeleton.build.hand,
          view,
        })
  const [mine, theirs] = [bladed(main, partner.from, view), bladed(skeleton, partner.to, own.view)]
  const at =
    partner.cross === true && mine !== undefined && theirs !== undefined
      ? crossed(
          mine,
          { ...theirs, at: apply(turn, theirs.at), toward: apply(turn, theirs.toward) },
          lowest(main) - lowest(skeleton),
        )
      : plus(
          plus(pointOf(main, partner.from, view), [ox, oy, oz]),
          scaled(apply(turn, pointOf(skeleton, partner.to, own.view)), -1),
        )
  const placed: Vec3 = partner.ground === true ? [at[0], lowest(main) - lowest(skeleton), at[2]] : at
  const [dx, dy, dz] = project(placed, view)
  const figure = figureOf(own)
  const shift = (p: Flat): Flat => [p[0] + dx, p[1] + dy]
  return {
    pieces: figure.pieces.map((piece) => ({
      ...piece,
      depth: piece.depth + dz,
      ...(piece.group === undefined ? {} : { group: `Partner ${piece.group}` }),
      strokes: piece.strokes.map((stroke) => moved(stroke, { scale: 1, at: [dx, dy] })),
    })),
    marks: Object.fromEntries(
      Object.entries(figure.marks).map(([name, p]) => [
        `partner${name.charAt(0).toUpperCase()}${name.slice(1)}`,
        shift(p),
      ]),
    ),
  }
}

type Owned = { readonly piece: Piece; readonly owner: string }
type Bounds = readonly [number, number, number, number]
const boundsOf = ({ strokes }: Piece): Bounds => {
  const points = strokes.flatMap(({ d }) => pointsOf(d))
  const xs = points.map(([x]) => x)
  const ys = points.map(([, y]) => y)
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}
const meets = ([a0, a1, a2, a3]: Bounds, [b0, b1, b2, b3]: Bounds) => a0 < b2 && b0 < a2 && a1 < b3 && b1 < a3

function outlined(owned: readonly Owned[]): readonly Piece[] {
  if (owned.every(({ owner }) => owner === "self")) return owned.map(({ piece }) => piece)
  const bounds = owned.map(({ piece }) => boundsOf(piece))
  return owned.map(({ piece, owner }, i) => {
    if (piece.group !== undefined || piece.bare === true) return piece
    const over = owned.some(
      (other, k) => other.owner !== owner && other.piece.depth < piece.depth && meets(bounds[i]!, bounds[k]!),
    )
    return over ? { ...piece, group: `${owner} ${String(i)}` } : piece
  })
}

const things: readonly Act[] = ["ride", "push", "fall", "seat", "carry", "bag"]

export function figureOf(spec: CharacterSpec): Figure {
  const { look } = spec
  const { build, preset, thing, holding, hands, angles, skeleton } = posed(spec)
  const view: View = { ...spec.view, centre: skeleton.joints.chest.at }
  const marked = [...new Set([...(preset.marks ?? []), ...spec.marks])] as Mark[]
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
    { eyes: look.eyes, expression: spec.expression, gaze: spec.gaze, marks: marked, aged: build.aged },
    headView,
  )
  const hair =
    look.headwear === "helmet"
      ? drawHair("helmet", "white", headView, spec.flow)
      : drawHair(look.hair, look.hairInk, headView, spec.flow)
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
  const marks: Record<string, Flat> = { head: at, face: at }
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
      strokes: heldStrokes(kind, side, {
        wrist: skeleton.joints[`${side}Wrist`],
        hand: build.hand,
        view,
        face: { at, near },
      }),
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
  for (const side of sides)
    marks[`${side}Foot`] = flat(
      plus(
        skeleton.joints[`${side}Ankle`].at,
        scaled(plus(skeleton.joints[`${side}Toe`].at, scaled(skeleton.joints[`${side}Ankle`].at, -1)), f.middle),
      ),
      view,
    )
  const owned: Owned[] = [
    ...body.map((piece) => ({ piece, owner: "self" })),
    ...held.map(({ side, strokes }) => ({ piece: { depth: behindHand(side), bare: true, strokes }, owner: "self" })),
  ]
  const act = preset.act
  if (thing !== undefined && act !== undefined && things.includes(act)) {
    const drawn = drawThing(act, thing, skeleton, { view, hand: build.hand })
    const under = Math.min(behindHand("left"), behindHand("right"))
    owned.push(
      ...drawn.pieces.map((piece) => ({ piece, owner: "thing" })),
      ...drawn.gripped.map((piece) => ({ piece: { ...piece, depth: under }, owner: "thing" })),
    )
    Object.assign(marks, drawn.marks)
  }
  if (thing !== undefined && preset.partner !== undefined) {
    const partner = partnerOf(spec, preset.partner, skeleton, view)
    owned.push(...partner.pieces.map((piece) => ({ piece, owner: "partner" })))
    Object.assign(marks, partner.marks)
  }
  return { pieces: outlined(owned), marks }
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
