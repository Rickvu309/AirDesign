import { describe, expect, it } from "vitest"
import { characterAliases } from "./aliases.js"
import { type CharacterSpec, figureOf } from "./character.js"
import { poseNames, poses } from "./poses.js"
import { builds, skeletonOf } from "./skeleton.js"
import { sheetBase } from "./testing/sheet.js"
import { apply } from "./view.js"

const spec = (over: Partial<CharacterSpec>): CharacterSpec => ({ ...sheetBase, ...over })
const adult = (name: keyof typeof poses) => skeletonOf(builds.adult, poses[name].joints).joints
const widthOf = (strokes: readonly { name: string; d: string }[], name: string) => {
  const d = strokes
    .filter((stroke) => stroke.name === name)
    .map((stroke) => stroke.d)
    .join(" ")
  const xs = (d.match(/-?\d*\.?\d+/g) ?? []).map(Number).filter((_, i) => i % 2 === 0)
  return xs.length === 0 ? 0 : Math.max(...xs) - Math.min(...xs)
}

describe("the poses a manhwa page needs", () => {
  it("names the standing, travelling and fighting poses and the words an agent tries", () => {
    for (const name of ["pockets", "walkAway", "crouchLand", "plant", "slam", "dash"] as const)
      expect(poseNames).toContain(name)
    for (const [guess, pose] of [
      ["handsInPockets", "pockets"],
      ["walkingAway", "walkAway"],
      ["crouchLanding", "crouchLand"],
      ["planted", "plant"],
      ["overhead", "slam"],
      ["lowDash", "dash"],
    ] as const)
      expect(characterAliases.pose[guess]).toBe(pose)
  })

  it("rests both hands at the hips for the cool stand", () => {
    const joints = adult("pockets")
    for (const side of ["left", "right"] as const) {
      const [wrist, hip, elbow, shoulder] = [
        joints[`${side}Wrist`].at,
        joints[`${side}Hip`].at,
        joints[`${side}Elbow`].at,
        joints[`${side}Shoulder`].at,
      ]
      expect(Math.hypot(wrist[0] - hip[0], wrist[1] - hip[1], wrist[2] - hip[2]), side).toBeLessThan(0.9)
      expect(Math.abs(wrist[1] - hip[1]), side).toBeLessThan(0.5)
      expect(Math.abs(elbow[0]), side).toBeGreaterThan(Math.abs(shoulder[0]))
    }
  })

  it("walks away from the camera with a stride", () => {
    const joints = adult("walkAway")
    expect(apply(joints.chest.turn, [0, 0, 1])[2]).toBeLessThan(-0.5)
    const [front, back] = [joints.leftAnkle.at[2] - joints.pelvis.at[2], joints.rightAnkle.at[2] - joints.pelvis.at[2]]
    expect(front * back).toBeLessThan(0)
    expect(Math.abs(front - back)).toBeGreaterThan(1)
  })

  it("drops into a crouch with one hand below the chest", () => {
    const joints = adult("crouchLand")
    for (const side of ["left", "right"] as const) expect(poses.crouchLand.joints[`${side}Knee`]![0]).toBeLessThan(-100)
    const low = Math.min(joints.leftWrist.at[1], joints.rightWrist.at[1])
    expect(low).toBeLessThan(joints.chest.at[1])
    expect(poses.crouchLand.joints.pelvis![0]).toBeGreaterThan(15)
  })

  it("kneels with the blade pointing into the ground", () => {
    const joints = adult("plant")
    expect(poses.plant.act).toBe("duel")
    expect(poses.plant.with).toContain("katana")
    expect(joints.rightWrist.at[1]).toBeLessThan(joints.pelvis.at[1] - 0.4)
    expect(apply(joints.rightWrist.turn, [0, 0, 1])[1]).toBeLessThan(-0.6)
    expect(Math.min(poses.plant.joints.leftKnee![0], poses.plant.joints.rightKnee![0])).toBeLessThan(-120)
  })

  it("holds the sword overhead in a wide stance for the slam", () => {
    const joints = adult("slam")
    expect(poses.slam.act).toBe("duel")
    for (const side of ["left", "right"] as const)
      expect(joints[`${side}Wrist`].at[1]).toBeGreaterThan(joints.head.at[1])
    const [left, right] = [joints.leftAnkle.at, joints.rightAnkle.at]
    expect(Math.hypot(left[0] - right[0], left[2] - right[2])).toBeGreaterThan(1.2)
  })

  it("trails the blade behind a low dash", () => {
    const joints = adult("dash")
    expect(poses.dash.act).toBe("duel")
    expect(joints.rightWrist.at[2]).toBeLessThan(joints.pelvis.at[2] - 0.6)
    const blade = apply(joints.rightWrist.turn, [0, 0, 1])
    expect(blade[2]).toBeLessThan(-0.6)
    expect(blade[1]).toBeGreaterThan(-0.7)
    expect(
      Math.min(...(["left", "right"] as const).map((side) => joints[`${side}Ankle`].at[2] - joints.pelvis.at[2])),
    ).toBeLessThan(-1.2)
    expect(poses.dash.joints.pelvis![0]).toBeGreaterThan(20)
    expect(joints.head.at[1]).toBeLessThan(adult("stand").head.at[1] - 0.4)
  })
})

describe("the camera", () => {
  it("draws a fist aimed at the reader much larger than the same fist aimed away", () => {
    const palm = (forward: number) =>
      widthOf(
        figureOf(
          spec({ pose: { name: "point", joints: { rightShoulder: [forward, 0, 0], rightElbow: [0, 0, 0] } } }),
        ).pieces.flatMap((piece) => piece.strokes),
        "Right palm",
      )
    expect(palm(90)).toBeGreaterThan(palm(-90) * 2.6)
  })

  it("looks up from a low camera, down from a high one, and cants a Dutch angle", () => {
    const model = (tilt: number) =>
      figureOf(spec({ view: { turn: -20, tilt, lean: 0 } })).pieces.flatMap((piece) => piece.strokes)
    const level = model(0)
    const low = model(-36)
    const high = model(32)
    expect(widthOf(low, "Right shoe")).toBeGreaterThan(widthOf(level, "Right shoe") * 1.6)
    expect(widthOf(high, "Head")).toBeGreaterThan(widthOf(level, "Head") * 1.12)
    const leanOf = (lean: number) => {
      const { marks } = figureOf(spec({ view: { turn: 0, tilt: 0, lean } }))
      return marks.head![0] - marks.pelvis![0]
    }
    expect(Math.abs(leanOf(24) - leanOf(0))).toBeGreaterThan(0.35)
  })
})
