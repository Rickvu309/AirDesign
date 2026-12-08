import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { wedge } from "./parts/testing.js"
import { drawnPart, looks } from "./testing/drawn-part.js"

const dial = {
  sizing: { w: "fixed", h: "fixed" },
  box: { x: 0, y: 0, w: 480, h: 240, rotation: 0, flipH: false, flipV: false },
} as const

const numbersIn = (d: string) => [...d.matchAll(/-?[0-9.]+/g)].map(([each]) => Number(each))
const arcsIn = (d: string) => [...d.matchAll(/A([0-9.]+) ([0-9.]+) 0 [01] 1|A([0-9.]+) ([0-9.]+) 0 [01] 0/g)]
const radiusOf = (x: number, y: number) => Math.hypot(x - 240, y - 240)

const pathOf = (layer: { readonly resolved: doom.Resolved }) => {
  const { geometry } = layer.resolved
  return geometry?.kind === "path" ? geometry.d : ""
}

describe("a slice on a half turn", () => {
  it("draws a ring from 9 o'clock over the top to 3 o'clock, as a circle in a box twice as wide as tall", () => {
    for (const look of looks) {
      const drawn = drawnPart(
        (kit) => kit.part("slice", { name: "Track", turn: "half", from: 0, to: 1, hole: 0.75 }, dial),
        look,
      )
      const d = pathOf(drawn.layer("Track"))
      const [startX, startY] = numbersIn(d)
      expect([startX, startY], look.label).toEqual([0, 240])
      for (const [, ...radii] of arcsIn(d)) {
        const [rx, ry] = radii.filter((each) => each !== undefined).map(Number)
        expect(rx, look.label).toBe(ry)
      }
      expect(arcsIn(d).map(([, rx, , ix]) => Number(rx ?? ix))).toEqual([240, 180])
      expect(drawn.problems, look.label).toEqual([])
    }
  })

  it("fills a share of the half turn clockwise from the left end", () => {
    const drawn = drawnPart(
      (kit) => kit.part("slice", { name: "Fill", turn: "half", from: 0, to: 0.5, hole: 0.75 }, dial),
      looks[0]!,
    )
    const numbers = numbersIn(pathOf(drawn.layer("Fill")))
    const [, , rx, ry, , , , endX, endY] = numbers
    expect([rx, ry, endX, endY]).toEqual([240, 240, 240, 0])
  })
})

describe("a slice on a full turn", () => {
  it("draws partial discs and rings", () => {
    expect(wedge(0, 0.54, 0.42)).toBe("M0.5 0 A0.5 0.5 0 1 1 0.3757 0.9843 L0.4478 0.7034 A0.21 0.21 0 1 0 0.5 0.29 Z")
    expect(wedge(0.75, 0.9, 0)).toBe("M0.5 0.5 L0 0.5 A0.5 0.5 0 0 1 0.2061 0.0955 Z")
  })

  it("draws a 100% disc and leaves the centre of a 100% ring open", () => {
    const outer = "M0.5 0 A0.5 0.5 0 0 1 0.5 1 A0.5 0.5 0 0 1 0.5 0 Z"
    const inner = "M0.5 0.25 A0.25 0.25 0 0 0 0.5 0.75 A0.25 0.25 0 0 0 0.5 0.25 Z"
    expect(wedge(0, 1, 0)).toBe(outer)
    expect(wedge(0, 1, 0.5)).toBe(`${outer} ${inner}`)
  })
})

describe("a target mark on a half turn", () => {
  it("crosses the ring along the radius at its share of the turn, reaching past both edges", () => {
    for (const look of looks) {
      const drawn = drawnPart(
        (kit) => kit.part("target-mark", { name: "Target", orientation: "radial", at: 0.55, hole: 0.75 }, dial),
        look,
      )
      const mark = drawn.layer("Target")
      const [fromX, fromY, toX, toY] = numbersIn(pathOf(mark))
      const angle = (-0.5 + 0.55) * Math.PI
      expect(Math.atan2(fromX! - 240, 240 - fromY!), look.label).toBeCloseTo(angle)
      expect(Math.atan2(toX! - 240, 240 - toY!), look.label).toBeCloseTo(angle)
      expect(radiusOf(fromX!, fromY!), look.label).toBeLessThan(180)
      expect(radiusOf(toX!, toY!), look.label).toBeGreaterThan(240)
      expect(doom.propOf(mark.stored, "strokes")?.[0], look.label).toMatchObject({ color: { var: "text" } })
      expect(doom.propOf(mark.stored, "bound")?.["stroke.weight"], look.label).toBe("part.target-mark.weight")
      expect(drawn.problems, look.label).toEqual([])
    }
  })
})
