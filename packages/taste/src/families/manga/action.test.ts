import { createCanvas, Path2D } from "@napi-rs/canvas"
import { describe, expect, it } from "vitest"
import { characterAliases } from "./aliases.js"
import { drawCharacter } from "./character.js"
import { type PoseName, poseNames, poses } from "./poses.js"
import { builds, type Joint, skeletonOf } from "./skeleton.js"
import { sheetBase } from "./testing/sheet.js"

const actions = ["run", "sprint", "jump", "punch", "kick", "lunge", "swordReady", "throw", "dodge", "fallBack"] as const
const atReader = ["run", "sprint", "punch", "kick", "lunge", "throw"] as const

type Point = readonly number[]
const minus = (a: Point, b: Point) => a.map((value, i) => value - b[i]!)
const length = (a: Point) => Math.hypot(...a)
const degrees = (a: Point, b: Point) =>
  (Math.acos(a.reduce((sum, value, i) => sum + value * b[i]!, 0) / (length(a) * length(b))) * 180) / Math.PI
const yaw = (a: Point) => (Math.atan2(a[2]!, a[0]!) * 180) / Math.PI

const skeleton = (name: PoseName) => skeletonOf(builds.teen, poses[name].joints).joints
const at = (name: PoseName, joint: Joint) => skeleton(name)[joint].at

const limbs = (["left", "right"] as const).flatMap((side) => [
  { root: `${side}Shoulder`, middle: `${side}Elbow`, end: `${side}Wrist` } as const,
  { root: `${side}Hip`, middle: `${side}Knee`, end: `${side}Ankle` } as const,
])
const straightness = (name: PoseName, limb: (typeof limbs)[number]) =>
  length(minus(at(name, limb.end), at(name, limb.root))) /
  (length(minus(at(name, limb.middle), at(name, limb.root))) + length(minus(at(name, limb.end), at(name, limb.middle))))

function solidity(name: PoseName, turn: number) {
  const size = 240
  const strokes = drawCharacter(
    { ...sheetBase, pose: { name, joints: {} }, view: { turn, tilt: 0, lean: 0 }, with: "none" },
    { w: size, h: size },
  )
  const context = createCanvas(size, size).getContext("2d")
  for (const stroke of strokes) {
    const path = new Path2D(stroke.d)
    if (stroke.fill !== undefined) context.fill(path)
    context.lineWidth = stroke.width ?? 1
    context.stroke(path)
  }
  const pixels = context.getImageData(0, 0, size, size).data
  const inked: (readonly [number, number])[] = []
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) if (pixels[(y * size + x) * 4 + 3]! > 128) inked.push([x, y])
  const turnOf = (o: Point, a: Point, b: Point) => (a[0]! - o[0]!) * (b[1]! - o[1]!) - (a[1]! - o[1]!) * (b[0]! - o[0]!)
  const half = (points: readonly Point[]) =>
    points.reduce<Point[]>((hull, point) => {
      while (hull.length > 1 && turnOf(hull.at(-2)!, hull.at(-1)!, point) <= 0) hull.pop()
      return [...hull, point]
    }, [])
  const sorted = [...inked].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const hull = [...half(sorted).slice(0, -1), ...half([...sorted].reverse()).slice(0, -1)]
  const area = hull.reduce((sum, a, i) => {
    const b = hull[(i + 1) % hull.length]!
    return sum + a[0]! * b[1]! - b[0]! * a[1]!
  }, 0)
  return Math.abs(area) / 2 / inked.length
}

describe("the action poses", () => {
  it("names jump, kick, throw and dodge beside the other action poses", () => {
    for (const name of actions) expect(poseNames).toContain(name)
    for (const guess of ["leap", "toss", "evade", "dodging"] as const)
      expect(poseNames).toContain(characterAliases.pose[guess])
  })

  it("curves the spine so the head leaves the line of the hips", () => {
    for (const name of actions) {
      const trunk = minus(at(name, "chest"), at(name, "pelvis"))
      const head = minus(at(name, "head"), at(name, "neck"))
      const lower = minus(at(name, "spine"), at(name, "pelvis"))
      const upper = minus(at(name, "neck"), at(name, "spine"))
      expect(degrees(trunk, head) + degrees(lower, upper), name).toBeGreaterThan(20)
    }
  })

  it("twists the shoulders against the hips", () => {
    for (const name of actions) {
      const hips = yaw(minus(at(name, "leftHip"), at(name, "rightHip")))
      const shoulders = yaw(minus(at(name, "leftShoulder"), at(name, "rightShoulder")))
      expect(Math.abs(shoulders - hips), name).toBeGreaterThan(20)
    }
  })

  it("stretches one limb out and tucks another", () => {
    for (const name of actions) {
      const reach = limbs.map((limb) => straightness(name, limb))
      expect(Math.max(...reach), name).toBeGreaterThan(0.95)
      expect(Math.min(...reach), name).toBeLessThan(0.8)
    }
  })

  it("reaches the leading hand or foot toward the reader", () => {
    for (const name of atReader) {
      const pelvis = at(name, "pelvis")
      const ends = (["leftWrist", "rightWrist", "leftAnkle", "rightAnkle"] as const).map(
        (end) => at(name, end)[2]! - pelvis[2]!,
      )
      expect(Math.max(...ends), name).toBeGreaterThan(1.4)
    }
  })

  it("reads in solid black: the hull is well wider than the body at every turn", { timeout: 60_000 }, () => {
    for (const name of actions)
      for (const turn of [-45, 0, 45]) expect(solidity(name, turn), `${name} at ${String(turn)}`).toBeGreaterThan(1.5)
  })
})
