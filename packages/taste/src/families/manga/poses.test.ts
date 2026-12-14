import { sameValue } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { type CharacterSpec, drawCharacter, figureOf } from "./character.js"
import { fingerChains, handShapes } from "./hands.js"
import hands from "./hands.json" with { type: "json" }
import { limitOf, poseNames, poseRefusal, poses } from "./poses.js"
import { builds, poseJoints, skeletonOf } from "./skeleton.js"
import { sheetBase } from "./testing/sheet.js"
import { project } from "./view.js"

const atReader = {
  name: "point" as const,
  joints: { rightShoulder: [90, 0, 0] as const, rightElbow: [0, 0, 0] as const },
}
const spec = (over: Partial<CharacterSpec>): CharacterSpec => ({ ...sheetBase, ...over })
const depthOf = (pieces: ReturnType<typeof figureOf>["pieces"], name: string) =>
  pieces.find(({ strokes }) => strokes.some((stroke) => stroke.name === name))!.depth

describe("the poses", () => {
  it("names at least 24 poses and keeps every one inside its joint limits", () => {
    expect(poseNames.length).toBeGreaterThanOrEqual(24)
    for (const name of poseNames) expect(poseRefusal(poses[name].joints), name).toBeUndefined()
  })

  it("names only known joints with three angles and known hands", () => {
    for (const name of poseNames) {
      const { joints, hands } = poses[name]
      for (const [joint, angles] of Object.entries(joints)) {
        expect(poseJoints, `${name} ${joint}`).toContain(joint)
        expect(angles, `${name} ${joint}`).toHaveLength(3)
      }
      expect(handShapes).toContain(hands.left)
      expect(handShapes).toContain(hands.right)
    }
  })

  it("gives every joint a range for each axis", () => {
    for (const joint of poseJoints) expect(limitOf(joint)).toHaveLength(3)
  })

  it("refuses an elbow or knee bent backwards and names the joint and its range", () => {
    expect(poseRefusal({ rightElbow: [-30, 0, 0] })).toBe(
      "rightElbow forward is -30 degrees and it bends from 0 to 160",
    )
    expect(poseRefusal({ leftKnee: [20, 0, 0] })).toBe("leftKnee forward is 20 degrees and it bends from -160 to 0")
    expect(poseRefusal({ head: [0, 90, 0] })).toBe("head twist is 90 degrees and it bends from -70 to 70")
    expect(poseRefusal({ leftElbow: [150, 0, 0], leftKnee: [-150, 0, 0] })).toBeUndefined()
  })

  it("replaces a preset joint with an override and keeps the rest of the pose", () => {
    const preset = figureOf(spec({ pose: { name: "wave", joints: {} } })).marks
    const lowered = figureOf(spec({ pose: { name: "wave", joints: { rightShoulder: [0, 0, 10] } } })).marks
    expect(lowered.rightWrist![1]).toBeGreaterThan(preset.rightWrist![1]! + 1)
    expect(lowered.leftWrist).toEqual(preset.leftWrist)
  })

  it("leans every action pose off the vertical so the figure carries a line of action", () => {
    const still = [
      "stand",
      "point",
      "wave",
      "think",
      "cry",
      "hugSelf",
      "lookBack",
      "armsCrossed",
      "handsOnHips",
      "holdBoth",
      "confess",
    ]
    for (const name of poseNames.filter((each) => !still.includes(each))) {
      const { joints } = skeletonOf(builds.teen, poses[name].joints)
      const [head, pelvis] = [joints.head.at, joints.pelvis.at]
      const feet = [joints.leftAnkle.at, joints.rightAnkle.at]
      const tilt = Math.hypot(head[0] - pelvis[0], head[2] - pelvis[2])
      const stance = Math.max(...feet.map((foot) => Math.hypot(foot[0] - pelvis[0], foot[2] - pelvis[2])))
      expect(tilt + stance, name).toBeGreaterThan(0.4)
    }
  })

  it("never stands both sides the same way", () => {
    for (const name of poseNames) {
      const joints: Readonly<Record<string, readonly number[]>> = poses[name].joints
      const mirrored = ["Shoulder", "Elbow", "Hip", "Knee"].every((joint) =>
        sameValue(joints[`left${joint}`], joints[`right${joint}`]),
      )
      if (name !== "bow" && name !== "cry") expect(mirrored, name).toBe(false)
    }
  })
})

describe("the hands", () => {
  it(
    "wraps each forearm and its hand in one heavy silhouette drawn as a run before their fills",
    { timeout: 60_000 },
    () => {
      for (const turn of [-45, 0, 35, 90]) {
        const strokes = drawCharacter(spec({ view: { turn, tilt: 0, lean: 0 } }), { w: 400, h: 900 })
        const heavy = strokes.find(({ name }) => name === "Contour")!.width
        for (const side of ["Left", "Right"] as const) {
          const fore = strokes.findIndex(({ name }) => name === `${side} forearm`)
          const palm = strokes.findIndex(({ name }) => name === `${side} palm`)
          let start = fore
          while (strokes[start - 1]?.name === "Contour") start--
          const run = strokes.slice(start, fore)
          const shapes = strokes.slice(fore, palm + 1).filter(({ name }) => /forearm|palm/.test(name))
          expect(run.length, `${side} at ${String(turn)}`).toBeGreaterThanOrEqual(shapes.length)
          expect(run.every(({ width }) => width === heavy)).toBe(true)
          expect(strokes.slice(fore, palm).every(({ name }) => name !== "Contour")).toBe(true)
        }
      }
    },
  )

  it("draws a relaxed hand as one silhouette with lines between the fingers", () => {
    const names = drawCharacter(spec({}), { w: 400, h: 900 }).map(({ name }) => name)
    expect(names.filter((name) => name === "Left index finger")).toHaveLength(0)
    expect(names.filter((name) => name === "Left finger line")).toHaveLength(3)
  })

  it(
    "paints each hand on the same side of the skirt as its forearm, both over it when hanging in front",
    { timeout: 60_000 },
    () => {
      for (const turn of [-45, 0, 35, 90]) {
        const order = drawCharacter(spec({ view: { turn, tilt: 0, lean: 0 } }), { w: 400, h: 900 }).map(
          ({ name }) => name,
        )
        const skirt = order.indexOf("Skirt")
        for (const side of ["Left", "Right"] as const) {
          const fore = order.indexOf(`${side} forearm`)
          const hand = order.lastIndexOf(`${side} palm`)
          expect(hand > skirt, `${side} at ${String(turn)}`).toBe(fore > skirt)
        }
      }
    },
  )

  it("folds crossed forearms over each other across the chest", () => {
    const { marks } = figureOf(spec({ pose: { name: "armsCrossed", joints: {} } }))
    const span = (side: "left" | "right") => {
      const [elbow, wrist] = [marks[`${side}Elbow`]!, marks[`${side}Wrist`]!]
      expect(Math.abs(wrist[1] - elbow[1]), side).toBeLessThan(Math.abs(wrist[0] - elbow[0]) * 0.4)
      return [Math.min(elbow[0], wrist[0]), Math.max(elbow[0], wrist[0])] as const
    }
    const [[a0, a1], [b0, b1]] = [span("left"), span("right")]
    expect(Math.min(a1, b1) - Math.max(a0, b0)).toBeGreaterThan(Math.min(a1 - a0, b1 - b0) * 0.6)
  })

  it("draws eleven shapes", () => {
    expect(handShapes).toEqual([
      "relaxed",
      "fist",
      "open",
      "palmOut",
      "point",
      "peace",
      "grip",
      "wrap",
      "pinch",
      "cradle",
      "rest",
    ])
  })

  it("puts the gripping thumb on the far side of the stick from the fingertips", () => {
    const chains = fingerChains("grip")
    const [gx = 0, gy = 0] = hands.grip.at
    const across = (p: readonly number[]) => [p[0]! - gx, p[1]! - gy] as const
    const thumb = across(chains[4]![3]!)
    for (const finger of chains.slice(0, 4)) {
      const tip = across(finger[3]!)
      expect(tip[0] * thumb[0] + tip[1] * thumb[1]).toBeLessThan(0)
    }
  })

  it("foreshortens an arm pointed at the reader and paints the hand over the forearm", () => {
    const toward = figureOf(spec({ pose: atReader }))
    const across = figureOf(spec({ pose: atReader, view: { turn: 90, tilt: 0, lean: 0 } }))
    const reach = ({ marks }: typeof toward) =>
      Math.hypot(marks.rightWrist![0] - marks.rightShoulder![0], marks.rightWrist![1] - marks.rightShoulder![1])
    expect(reach(toward)).toBeLessThan(reach(across) * 0.3)
    const pieces = toward.pieces
    const hand = pieces.filter(({ strokes }) => strokes.some(({ name }) => name === "Right palm"))
    expect(Math.max(...hand.map(({ depth }) => depth))).toBeGreaterThan(depthOf(pieces, "Right forearm"))
  })

  it("paints an arm pointed at the reader over the top", () => {
    const { pieces } = figureOf(spec({ pose: atReader }))
    expect(depthOf(pieces, "Right forearm")).toBeGreaterThan(depthOf(pieces, "Chest"))
  })

  it("shows the palm, the back, the thumb and the edge as different outlines", () => {
    const outline = (turn: number) =>
      fingerChains("open")
        .flat()
        .map((p) => project(p, { turn, tilt: 0, lean: 0 }))
        .map(([x]) => Math.round(x * 100))
    const widths = [90, -90, 0, 180].map((turn) => Math.max(...outline(turn)) - Math.min(...outline(turn)))
    expect(widths[2]).toBeLessThan(widths[0]! * 0.6)
    expect(widths[3]).toBeLessThan(widths[0]! * 0.6)
  })
})
