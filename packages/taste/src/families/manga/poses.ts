import art from "./art.json" with { type: "json" }
import type { HandShape } from "./hands.js"
import type { Angles, Side } from "./skeleton.js"

export type Pose = { readonly joints: Angles; readonly hands: Readonly<Record<Side, HandShape>> }
export type PoseName = keyof typeof art.poses

export const poses = art.poses as unknown as Readonly<Record<PoseName, Pose>>
export const poseNames = Object.keys(poses) as readonly PoseName[]
