import type { HandShape } from "./hands.js"
import type { HeldName } from "./held.js"
import pages from "./pages.json" with { type: "json" }
import data from "./poses.json" with { type: "json" }
import { type Angles, type PoseJoint, type Side, sides } from "./skeleton.js"
import type { Act, ThingName } from "./things.js"

export type Partner = {
  readonly turn: number
  readonly pose?: string
  readonly cross?: boolean
  readonly from: string
  readonly to: string
  readonly shift: readonly number[]
  readonly mirror?: boolean
  readonly ground?: boolean
  readonly build?: string
  readonly joints?: Angles
  readonly hands?: Readonly<Record<Side, HandShape>>
}
export type Pose = {
  readonly joints: Angles
  readonly hands: Readonly<Record<Side, HandShape>>
  readonly act?: Act
  readonly with?: readonly (ThingName | "none")[]
  readonly fits?: Readonly<Record<string, { readonly joints: Angles }>>
  readonly holding?: Readonly<Partial<Record<Side, HeldName>>>
  readonly marks?: readonly string[]
  readonly partner?: Partner
}

const listed = { ...data.poses, ...pages.poses }

export const poses = listed as unknown as Readonly<Record<keyof typeof listed, Pose>>

export type PoseName = keyof typeof poses
export const poseNames = Object.keys(poses) as readonly PoseName[]

type Range = readonly [number, number]
type Limit = readonly [Range, Range, Range]
const limits = data.limits as unknown as Readonly<Record<string, Limit>>

export const limitOf = (joint: PoseJoint): Limit => {
  const side = sides.find((each) => joint.startsWith(each))
  return limits[side === undefined ? joint : joint.slice(side.length)]!
}

const axes = ["forward", "twist", "out"] as const

type Axis = readonly [PoseJoint, 0 | 1 | 2]
type Cost = (values: readonly number[]) => number
const armParts = { Shoulder: [0, 1, 2], Elbow: [0], Wrist: [0, 1, 2] } as const
const armJoints = ["Shoulder", "Elbow", "Wrist"] as const
export const armAxes = (side: Side): readonly Axis[] =>
  armJoints.flatMap((part) => armParts[part].map((axis): Axis => [`${side}${part}`, axis]))

export const anglesFrom = (each: readonly Axis[], values: readonly number[]): Angles => {
  const set: Record<string, [number, number, number]> = {}
  each.forEach(([joint, axis], i) => ((set[joint] ??= [0, 0, 0])[axis] = values[i]!))
  return set as Angles
}

type Search = { readonly steps: readonly number[]; readonly rounds: number }
export function descend(each: readonly Axis[], start: readonly number[], cost: Cost, { steps, rounds }: Search) {
  const values = [...start]
  let best = cost(values)
  for (const step of steps)
    for (let round = 0; round < rounds; round++) {
      let moved = false
      each.forEach(([joint, axis], i) => {
        const [low, high] = limitOf(joint)[axis]!
        for (const sign of [1, -1]) {
          const tried = values.with(i, Math.min(high, Math.max(low, values[i]! + sign * step)))
          const score = cost(tried)
          if (score < best) {
            best = score
            values.splice(0, values.length, ...tried)
            moved = true
          }
        }
      })
      if (!moved) break
    }
  return values
}

export function poseRefusal(joints: Angles): string | undefined {
  for (const [joint, angles] of Object.entries(joints) as [PoseJoint, readonly number[]][]) {
    const limit = limitOf(joint)
    const axis = angles.findIndex((angle, i) => angle < limit[i]![0] || angle > limit[i]![1])
    if (axis < 0) continue
    const [low, high] = limit[axis]!
    return `${joint} ${axes[axis]!} is ${String(angles[axis])} degrees and it bends from ${String(low)} to ${String(high)}`
  }
  return undefined
}

export function thingOf(pose: PoseName, asked: ThingName | "none" | undefined): ThingName | undefined {
  const own = poses[pose].with ?? []
  if (asked === "none") return undefined
  const thing = asked !== undefined && own.includes(asked) ? asked : own[0]
  return thing === "none" ? undefined : thing
}

const blades = data.blades as Readonly<Partial<Record<ThingName, HeldName>>>

export function bladeFor(pose: PoseName, thing: ThingName | undefined): HeldName | undefined {
  return poses[pose].act === "duel" && thing !== undefined ? blades[thing] : undefined
}
