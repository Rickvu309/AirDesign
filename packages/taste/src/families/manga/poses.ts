import type { HandShape } from "./hands.js"
import data from "./poses.json" with { type: "json" }
import { type Angles, type PoseJoint, type Side, sides } from "./skeleton.js"

export type Pose = { readonly joints: Angles; readonly hands: Readonly<Record<Side, HandShape>> }

export const poses = data.poses as unknown as Readonly<Record<keyof typeof data.poses, Pose>>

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
