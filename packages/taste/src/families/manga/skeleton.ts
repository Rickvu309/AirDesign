import art from "./art.json" with { type: "json" }
import { type Turn, type Vec3, about, apply, identity, plus, times } from "./view.js"

type Proportions = (typeof art.builds)["teen"]
type Sections = Readonly<Record<string, readonly (readonly number[])[]>>
export type Build = Proportions & { readonly heads: number; readonly span?: number; readonly sections?: Sections }

const rig = art.rig
const torsoOf = (b: Proportions) => b.shoulder * rig.torso
const sized = (b: Proportions): Build => ({
  ...b,
  heads: 1 + b.neck + b.thigh + b.shin + b.ankle + rig.rise + torsoOf(b),
})

export const builds = {
  child: sized(art.builds.child),
  teen: sized(art.builds.teen),
  adult: sized(art.builds.adult),
  elderly: sized(art.builds.elderly),
}

export const bodyNames = Object.keys(art.bodies) as readonly (keyof typeof art.bodies)[]
export type BodyName = (typeof bodyNames)[number]

export function bodied(build: Build, body: BodyName | undefined): Build {
  if (body === undefined) return build
  const shape = art.bodies[body]
  const widen: Record<string, number> = { ...build.widen }
  for (const [part, k] of Object.entries(shape.widen)) widen[part] = (widen[part] ?? 1) * k
  const sections: Sections = shape.sections
  return { ...build, span: (build.span ?? 1) * shape.span, hip: build.hip * shape.hip, widen, sections }
}

export const sides = ["left", "right"] as const
export type Side = (typeof sides)[number]
const limbJoints = ["Shoulder", "Elbow", "Wrist", "Hip", "Knee", "Ankle"] as const
const coreJoints = ["pelvis", "spine", "chest", "neck", "head"] as const
export type PoseJoint = (typeof coreJoints)[number] | `${Side}${(typeof limbJoints)[number]}`
export const poseJoints: readonly PoseJoint[] = [
  ...coreJoints,
  ...sides.flatMap((side) => limbJoints.map((joint): PoseJoint => `${side}${joint}`)),
]
export type Joint = PoseJoint | `${Side}${"Hand" | "Toe"}`
export type Angles = Partial<Record<PoseJoint, Vec3>>
export type Placed = { readonly at: Vec3; readonly turn: Turn }
export type Skeleton = { readonly build: Build; readonly joints: Readonly<Record<Joint, Placed>> }

const bends: Readonly<Record<string, readonly number[]>> = art.bends

function localTurn(joint: PoseJoint, angles: Angles): Turn {
  const [x0, y0, z0] = angles[joint] ?? [0, 0, 0]
  const side = sides.find((s) => joint.startsWith(s))
  if (side === undefined) return times(about.z(z0), times(about.y(y0), about.x(x0)))
  const range = bends[joint.slice(side.length)]
  const x = range === undefined ? x0 : Math.min(range[1]!, Math.max(range[0]!, x0))
  const flip = side === "right" ? -1 : 1
  return times(about.z(z0 * flip), times(about.y(y0 * flip), about.x(-x)))
}

export function skeletonOf(build: Build, angles: Angles): Skeleton {
  const joints: Partial<Record<Joint, Placed>> = {}
  const torso = torsoOf(build)
  const place = (joint: Joint, parent: Joint | undefined, offset: Vec3) => {
    const base = parent === undefined ? { at: [0, 0, 0] as Vec3, turn: identity } : joints[parent]!
    const at = plus(base.at, apply(base.turn, offset))
    const own = (poseJoints as readonly string[]).includes(joint) ? localTurn(joint as PoseJoint, angles) : identity
    joints[joint] = { at, turn: times(base.turn, own) }
  }
  place("pelvis", undefined, [0, build.ankle + build.shin + build.thigh + rig.rise, 0])
  place("spine", "pelvis", [0, torso * rig.spine, 0])
  place("chest", "spine", [0, torso * rig.chest, 0])
  place("neck", "chest", [0, torso * rig.neck, 0])
  place("head", "neck", [0, build.neck, 0])
  for (const side of sides) {
    const out = side === "left" ? 1 : -1
    place(`${side}Shoulder`, "chest", [
      out * build.shoulder * rig.shoulderOut * (build.span ?? 1),
      torso * rig.shoulderUp,
      rig.shoulderBack,
    ])
    place(`${side}Elbow`, `${side}Shoulder`, [0, -build.upper, 0])
    place(`${side}Wrist`, `${side}Elbow`, [0, -build.fore, 0])
    place(`${side}Hand`, `${side}Wrist`, [0, -build.hand, 0])
    place(`${side}Hip`, "pelvis", [out * build.hip, -rig.rise, 0])
    place(`${side}Knee`, `${side}Hip`, [0, -build.thigh, 0])
    place(`${side}Ankle`, `${side}Knee`, [0, -build.shin, 0])
    place(`${side}Toe`, `${side}Ankle`, [0, -build.ankle * rig.toeDrop, build.foot * rig.toeReach])
  }
  return { build, joints: joints as Record<Joint, Placed> }
}
