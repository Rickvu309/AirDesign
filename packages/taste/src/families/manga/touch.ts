import { type Partner, anglesFrom, armAxes, descend, poses } from "./poses.js"
import { type Angles, type Build, type Joint, type Skeleton, skeletonOf } from "./skeleton.js"
import data from "./touch.json" with { type: "json" }
import { type Turn, type Vec3, apply, plus, scaled } from "./view.js"

export type Touch = keyof typeof data.touches
export const touches = Object.keys(data.touches) as readonly Touch[]

type Spec = {
  readonly on: string
  readonly joint: string
  readonly seen: number
  readonly hand?: boolean
  readonly at: readonly number[]
  readonly normal: readonly number[]
  readonly fingers: readonly number[]
  readonly hold?: Readonly<Record<string, readonly number[]>>
  readonly seed: Readonly<Record<string, readonly number[]>>
}
const specs = data.touches as Readonly<Record<Touch, Spec>>
export type Spot = { readonly at: Vec3; readonly normal: Vec3; readonly fingers: Vec3 }
export type Placement = { readonly turn: Turn; readonly placed: Vec3 }

const vec = ([a = 0, b = 0, c = 0]: readonly number[]): Vec3 => [a, b, c]
const unit = (v: Vec3): Vec3 => scaled(v, 1 / (Math.hypot(...v) || 1))
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const anglesOf = (joints: Readonly<Record<string, readonly number[]>> = {}): Angles =>
  Object.fromEntries(Object.entries(joints).map(([joint, each]) => [joint, vec(each)]))

export const onPartner = (touch: Touch) => specs[touch].on === "partner"

export const seenAt = (touch: Touch) => specs[touch].seen

export const touchHold = (touch: Touch): Angles => (onPartner(touch) ? {} : anglesOf(specs[touch].hold))

export function touchPartner(touch: Touch, build: Build): Partner | undefined {
  if (!onPartner(touch)) return undefined
  const span = (build.upper + build.fore) / data.reach
  return {
    ...data.partner,
    shift: data.partner.shift.map((each) => each * span),
    pose: "stand",
    joints: { ...poses.stand.joints, ...anglesOf(specs[touch].hold) },
    hands: { left: "relaxed", right: "rest" },
  }
}

export function spotOf(touch: Touch, skeleton: Skeleton, place?: Placement): Spot {
  const spec = specs[touch]
  const joint = skeleton.joints[spec.joint as Joint]
  const size = spec.hand === true ? skeleton.build.hand : 1
  const world = (p: Vec3) => (place === undefined ? p : plus(apply(place.turn, p), place.placed))
  const turned = (v: Vec3) => unit(place === undefined ? v : apply(place.turn, v))
  const normal = turned(apply(joint.turn, unit(vec(spec.normal))))
  const at = plus(
    world(plus(joint.at, apply(joint.turn, scaled(vec(spec.at), size)))),
    scaled(normal, data.lift * skeleton.build.hand),
  )
  return { at, normal, fingers: turned(apply(joint.turn, unit(vec(spec.fingers)))) }
}

export function palmOf(skeleton: Skeleton): Spot {
  const wrist = skeleton.joints.rightWrist
  const [x, y, z] = data.palm
  return {
    at: plus(wrist.at, apply(wrist.turn, scaled([-x!, y!, z!], skeleton.build.hand))),
    normal: apply(wrist.turn, [1, 0, 0]),
    fingers: apply(wrist.turn, [0, -1, 0]),
  }
}

const axes = armAxes("right")

export function reach(touch: Touch, build: Build, angles: Angles, spot: Spot): Angles {
  const seed = anglesOf(specs[touch].seed)
  const start = axes.map(([joint, axis]) => seed[joint]?.[axis] ?? 0)
  const cost = (each: readonly number[], turned: number) => {
    const palm = palmOf(skeletonOf(build, { ...angles, ...anglesFrom(axes, each) }))
    const miss = Math.hypot(...plus(palm.at, scaled(spot.at, -1))) / build.hand
    return (
      miss * miss +
      turned *
        (data.weights.normal * (1 + dot(palm.normal, spot.normal)) +
          data.weights.fingers * (1 - dot(palm.fingers, spot.fingers)))
    )
  }
  const aimed = descend(axes, start, (each) => cost(each, 0), data)
  const settled = descend(axes, aimed, (each) => cost(each, 1), data)
  return anglesFrom(axes, settled)
}
