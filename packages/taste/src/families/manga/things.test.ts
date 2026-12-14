import { describe, expect, it } from "vitest"
import { type CharacterSpec, drawCharacter, figureOf } from "./character.js"
import { characterLayers } from "./layers.js"
import { type PoseName, poseNames, poses, thingOf } from "./poses.js"
import { sheetBase } from "./testing/sheet.js"
import { thingNames } from "./things.js"

const turns = [-45, 0, 45, 90] as const
const spec = (name: PoseName, turn: number, over: Partial<CharacterSpec> = {}): CharacterSpec => ({
  ...sheetBase,
  pose: { name, joints: {} },
  view: { turn, tilt: 0, lean: 0 },
  ...over,
})
const gap = (a: readonly number[] | undefined, b: readonly number[] | undefined) =>
  Math.hypot(a![0]! - b![0]!, a![1]! - b![1]!)
const named = (pieces: ReturnType<typeof figureOf>["pieces"], name: string) =>
  pieces.filter(({ strokes }) => strokes.some((stroke) => stroke.name === name))
const heads = (pieces: ReturnType<typeof figureOf>["pieces"]) =>
  pieces.flatMap(({ strokes }) => strokes).filter(({ name }) => name === "Head").length

describe("poses that act with things and each other", () => {
  it("names the beats manga pages are made of", () => {
    for (const name of [
      "ride",
      "push",
      "sitOn",
      "carry",
      "shoulderBag",
      "piggyback",
      "bowDeep",
      "bowFolded",
      "confess",
      "confessLetter",
      "hug",
      "holdHands",
      "kneel",
      "reachOut",
      "fallOff",
    ])
      expect(poseNames).toContain(name)
  })

  it("puts the rider's hands on the bars, feet on the pedals and seat on the saddle at every turn", () => {
    for (const vehicle of ["bicycle", "scooter", "motorbike"] as const)
      for (const turn of turns) {
        const where = `${vehicle} at ${String(turn)}`
        const { pieces, marks } = figureOf(spec("ride", turn, { with: vehicle }))
        expect(named(pieces, "Front tyre"), where).toHaveLength(1)
        expect(named(pieces, "Rear tyre"), where).toHaveLength(1)
        expect(gap(marks.leftGrip, marks.barLeft), where).toBeLessThan(0.3)
        expect(gap(marks.rightGrip, marks.barRight), where).toBeLessThan(0.3)
        expect(gap(marks.pelvis, marks.seat), where).toBeLessThan(0.6)
        if (vehicle === "bicycle") {
          expect(gap(marks.leftFoot, marks.pedalLeft), where).toBeLessThan(0.25)
          expect(gap(marks.rightFoot, marks.pedalRight), where).toBeLessThan(0.25)
        }
        const lowest = Math.max(marks.leftToe![1]!, marks.rightToe![1]!)
        expect(marks.ground![1], where).toBeGreaterThan(lowest)
      }
  })

  it("draws a bicycle under ride by default and nothing when with is none", () => {
    expect(named(figureOf(spec("ride", 45)).pieces, "Front tyre")).toHaveLength(1)
    expect(named(figureOf(spec("ride", 45, { with: "none" })).pieces, "Front tyre")).toHaveLength(0)
    expect(named(figureOf(spec("stand", 45)).pieces, "Front tyre")).toHaveLength(0)
  })

  it("walks beside a bicycle with a hand on the near grip", () => {
    for (const turn of turns) {
      const { marks } = figureOf(spec("push", turn))
      expect(gap(marks.rightGrip, marks.barLeft), String(turn)).toBeLessThan(0.3)
      expect(marks.ground![1]).toBeGreaterThan(Math.max(marks.leftToe![1]!, marks.rightToe![1]!) - 0.2)
    }
  })

  it("throws a bicycle on the ground under a rider falling off it", () => {
    const { pieces, marks } = figureOf(spec("fallOff", 0))
    expect(named(pieces, "Front tyre")).toHaveLength(1)
    expect(marks.ground![1]).toBeGreaterThan(marks.pelvis![1]! + 1)
  })

  it("sits on a chair, a bench or a step whose seat is under the hips and whose base is on the ground", () => {
    for (const seat of ["chair", "bench", "step"] as const)
      for (const turn of turns) {
        const where = `${seat} at ${String(turn)}`
        const { pieces, marks } = figureOf(spec("sitOn", turn, { with: seat }))
        expect([...named(pieces, "Seat"), ...named(pieces, "Step")], where).not.toHaveLength(0)
        expect(gap(marks.pelvis, marks.seat), where).toBeLessThan(0.6)
        expect(marks.ground![1]!, where).toBeGreaterThan(Math.max(marks.leftToe![1]!, marks.rightToe![1]!) - 0.2)
      }
  })

  it("carries a box between the hands, a bag on the shoulder and a child on the back", () => {
    for (const turn of turns) {
      const box = figureOf(spec("carry", turn))
      expect(named(box.pieces, "Box"), String(turn)).toHaveLength(1)
      expect(gap(box.marks.leftGrip, box.marks.boxLeft)).toBeLessThan(0.3)
      expect(gap(box.marks.rightGrip, box.marks.boxRight)).toBeLessThan(0.3)
      expect(named(figureOf(spec("shoulderBag", turn)).pieces, "Bag")).toHaveLength(1)
      expect(heads(figureOf(spec("piggyback", turn)).pieces)).toBe(2)
    }
  })

  it("draws two people for a hug and for holding hands, with the held hands meeting", () => {
    for (const turn of turns) {
      expect(heads(figureOf(spec("hug", turn)).pieces), String(turn)).toBe(2)
      const pair = figureOf(spec("holdHands", turn))
      expect(heads(pair.pieces), String(turn)).toBe(2)
      expect(gap(pair.marks.rightGrip, pair.marks.partnerLeftGrip), String(turn)).toBeLessThan(0.3)
    }
    expect(heads(figureOf(spec("hug", 0, { with: "none" })).pieces)).toBe(1)
  })

  it("dresses the partner in the look it is given", () => {
    const plain = figureOf(spec("hug", 0)).pieces
    const elder = figureOf(spec("hug", 0, { partner: { build: "elderly", hair: "long" } })).pieces
    expect(JSON.stringify(elder)).not.toBe(JSON.stringify(plain))
  })

  it("blushes and lowers the head to confess, and holds out a letter in both hands", () => {
    const strokes = (name: PoseName) => drawCharacter(spec(name, 0), { w: 300, h: 600 }).map(({ name }) => name)
    expect(strokes("confess").some((name) => /blush/i.test(name))).toBe(true)
    expect(strokes("confessLetter")).toContain("Letter")
    expect(poses.confess.joints.head![0]).toBeGreaterThan(10)
  })

  it("bows deep from the hips and bows with arms folded across the chest", () => {
    const deep = figureOf(spec("bowDeep", 90)).marks
    expect(Math.abs(deep.head![0]! - deep.pelvis![0]!)).toBeGreaterThan(1.2)
    const folded = figureOf(spec("bowFolded", 0)).marks
    expect(folded.leftWrist![0]!).toBeLessThan(folded.rightWrist![0]!)
    expect(folded.leftWrist![1]!).toBeLessThan(folded.pelvis![1]!)
  })

  it("foreshortens an arm reaching out at the reader", () => {
    const toward = figureOf(spec("reachOut", 0)).marks
    const side = figureOf(spec("reachOut", 90)).marks
    const reach = (m: typeof toward) => gap(m.rightWrist, m.rightShoulder)
    expect(reach(toward)).toBeLessThan(reach(side) * 0.5)
  })

  it("draws the pose's own thing for a thing it cannot use, and none for none", () => {
    expect(thingOf("ride", "chair")).toBe("bicycle")
    expect(thingOf("ride", "scooter")).toBe("scooter")
    expect(thingOf("ride", "none")).toBeUndefined()
    expect(thingOf("stand", "bicycle")).toBeUndefined()
    expect(thingNames).toContain("bench")
  })

  it("keeps two people with their things inside the layer budget", () => {
    for (const name of ["ride", "hug", "piggyback", "sitOn", "carry"] as const) {
      const layers = characterLayers(drawCharacter(spec(name, 45), { w: 400, h: 600 }), 400, 600).length
      expect(layers, name).toBeLessThanOrEqual(300)
    }
  })
})
