import { pathLimit, pathSegments } from "@airdesign/doom"
import { Path2D, PathOp, createCanvas } from "@napi-rs/canvas"
import { describe, expect, it } from "vitest"
import { drawHair, hairInks, hairStyles } from "./hair.js"
import { headFrame } from "./head-view.js"
import { placed } from "./ink.js"
import { doublesBack } from "./testing/hair-outline.js"

const front = { turn: 0, tilt: 0, lean: 0 }
const context = createCanvas(1, 1).getContext("2d")

describe("hair", () => {
  it("allows a pointed clump but catches a curl inside its edge", () => {
    expect(doublesBack("M0 0Q10 40 2 60L18 5Z")).toBe(false)
    expect(doublesBack("M0 0C0 -15 7 20 2 60L18 5Z")).toBe(true)
    expect(doublesBack("M0 0C20 20 -20 20 0 0Z")).toBe(true)
  })

  it("draws a helmet shell over the head at every turn instead of hair", () => {
    for (let turn = -180; turn <= 180; turn += 15) {
      const { behind, front: cap } = drawHair("helmet", "white", { ...front, turn })
      const strokes = [...behind, ...cap]
      expect(
        strokes.some((s) => s.name === "Helmet" && s.fill === "paper"),
        String(turn),
      ).toBe(true)
      expect(
        strokes.filter((s) => s.name.startsWith("Hair")).map((s) => s.name),
        String(turn),
      ).toEqual([])
    }
  })

  it.each(hairStyles)("keeps every curved %s edge moving toward its tip", (style) => {
    for (let turn = -180; turn <= 180; turn += 5) {
      const { behind, front: cap } = drawHair(style, "black", { ...front, turn })
      const masses = [...behind, ...cap].filter((s) => s.fill === "ink" || s.fill === "tone")
      expect(
        masses.filter((s) => doublesBack(s.d)).map((s) => s.name),
        String(turn),
      ).toEqual([])
    }
  })

  it.each(hairStyles)("keeps the near ear clear in tilted %s profiles", (style) => {
    for (const turn of [-90, -78, -45, 45, 78, 90]) {
      for (const tilt of [-35, 35]) {
        const view = { turn, tilt, lean: 15 }
        const {
          side,
          nod,
          ear: [x, y],
        } = headFrame(view)
        const point = placed({ scale: 1, at: [0, 0], angle: view.lean + side * nod, flip: side < 0 })
        const hair = drawHair(style, "black", view)
          .front.filter((s) => s.fill === "ink" || s.fill === "tone")
          .map((s) => new Path2D(s.d))
        for (const [dx, dy] of [
          [0, 0],
          [-0.025, -0.04],
          [-0.025, 0.035],
          [0, 0.06],
        ] as const) {
          const at = point([x + dx, y + dy])
          expect(hair.some((path) => context.isPointInPath(path, ...at))).toBe(false)
        }
      }
    }
  })

  it("offers eight distinct silhouettes", () => {
    expect(hairStyles).toEqual(
      expect.arrayContaining(["bob", "long", "short", "ponytail", "twinTails", "messyMedium", "undercut", "braid"]),
    )
    const cuts = hairStyles.map((style) => {
      const { behind, front: cap } = drawHair(style, "black", front)
      return [...behind, ...cap]
        .filter((s) => s.fill === "ink")
        .map((s) => s.d)
        .join("")
    })
    expect(new Set(cuts).size).toBe(hairStyles.length)
  })

  it.each(hairStyles)("keeps the %s crown covered and eyes clear through a full turn", (style) => {
    for (const [turn, eyes] of [
      [0, [-0.16, 0.16]],
      [45, [-0.03, 0.25]],
      [70, [0.12, 0.32]],
      [90, [0.24]],
      [120, []],
      [150, []],
      [180, []],
    ] as const) {
      for (const side of [-1, 1]) {
        const { front: cap, behind } = drawHair(style, "black", { ...front, turn: turn * side })
        const masses = (eyes.length ? cap : [...behind, ...cap])
          .filter((s) => s.fill === "ink")
          .map((s) => new Path2D(s.d))
        const covered = (x: number, y: number) => masses.some((p) => context.isPointInPath(p, x * side, y))
        expect(covered(0, -0.43)).toBe(true)
        for (const eye of eyes) expect(covered(eye, 0.05)).toBe(false)
        expect([...behind, ...cap].some((s) => s.fill === "paper" && s.d.includes("ZM"))).toBe(true)
      }
    }
  })

  it.each(hairStyles)("draws %s in every ink within the path budget", (style) => {
    for (const colour of hairInks)
      for (const turn of [-180, -120, -90, -45, 0, 45, 90, 120, 180]) {
        const { behind, front: cap } = drawHair(style, colour, { turn, lean: 15, tilt: -20 }, 30)
        const strokes = [...behind, ...cap]
        expect(strokes.length).toBeLessThanOrEqual(10)
        for (const { d } of strokes) {
          expect(pathSegments(d, true).length).toBeGreaterThan(1)
          expect(d.length).toBeLessThan(pathLimit)
        }
      }
  })

  it.each(["ponytail", "twinTails", "braid"] as const)("keeps each %s tie on the scalp in strong wind", (style) => {
    for (const flow of [-90, 90]) {
      for (let turn = -180; turn <= 180; turn += 15) {
        const { behind, front: cap } = drawHair(style, "black", { turn, tilt: -35, lean: 0 }, flow)
        const shapes = [...behind, ...cap].filter((s) => s.fill === "ink")
        const ties = shapes.filter((s) => s.name === "Hair tie")
        expect(ties).toHaveLength(style === "twinTails" ? 2 : 1)
        for (const tie of ties) {
          const overlaps = shapes.some(
            (s) =>
              s.name !== "Hair tie" && new Path2D(s.d).op(new Path2D(tie.d), PathOp.Intersect).toSVGString() !== "",
          )
          expect(overlaps).toBe(true)
        }
      }
    }
  })

  it.each(["ponytail", "twinTails"] as const)("keeps the %s tie fixed and bends the tips with the wind", (style) => {
    const points = (flow: number) => pathSegments(drawHair(style, "black", front, flow).behind[0]!.d)
    const still = points(0)
    const swept = points(-35)
    expect(swept.slice(0, 2)).toEqual(still.slice(0, 2))
    const left = (path: typeof swept) => Math.min(...path.map((p) => (p.kind === "close" ? 0 : p.to.x)))
    expect(left(swept)).toBeLessThan(left(still) - 0.25)
  })

  it("sweeps the braid in either direction while keeping its roots still", () => {
    const left = drawHair("braid", "tone", front, -35)
    const right = drawHair("braid", "tone", front, 35)
    expect(left.front).toEqual(right.front)
    expect(left.behind).not.toEqual(right.behind)
  })
})
