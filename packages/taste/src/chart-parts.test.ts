import { propOf } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { emphases } from "./block-props.js"
import { kitFor } from "./parts/index.js"
import { drawnPart, looks } from "./testing/drawn-part.js"
import { style } from "./styles.js"
import { variablesOf } from "./variables.js"

describe.each(looks)("chart parts in $label", (look) => {
  const variables = variablesOf(look.theme, look.format.size)

  it("keeps whisker caps at both ends of the interval in either direction", () => {
    for (const orientation of ["horizontal", "vertical"])
      for (const emphasis of emphases) {
        const drawn = drawnPart((kit) => kit.part("whisker", { orientation, emphasis }), look)
        const { box, resolved } = drawn.layer("Whisker")
        const { w, h } = box
        expect(drawn.problems).toEqual([])
        expect(orientation === "horizontal" ? h : w).toBe(variables["part.whisker.cap"])
        const end = orientation === "horizontal" ? w : h
        const cap = orientation === "horizontal" ? h : w
        expect(resolved.geometry).toMatchObject(
          orientation === "horizontal"
            ? { kind: "path", d: `M0 ${cap / 2}L${end} ${cap / 2}M0 0L0 ${cap}M${end} 0L${end} ${cap}` }
            : { kind: "path", d: `M${cap / 2} 0L${cap / 2} ${end}M0 0L${cap} 0M0 ${end}L${cap} ${end}` },
        )
        expect(end).toBeGreaterThan(cap)
        expect(resolved.stroke?.weight).toBe(variables["part.whisker.weight"])
      }
  })

  it("draws a whole pictogram unit of the same size for both groups", () => {
    for (const shape of ["circle", "square"])
      for (const emphasis of emphases) {
        const drawn = drawnPart((kit) => kit.part("pictogram-unit", { shape, emphasis }), look)
        const { box, resolved } = drawn.layer("Pictogram unit")
        const size = variables["part.pictogram-unit.size"]
        expect(drawn.problems).toEqual([])
        expect(drawn.icons).toEqual([])
        expect(box).toMatchObject({ w: size, h: size })
        expect(resolved.geometry?.kind).toBe(shape === "circle" ? "ellipse" : "rect")
        expect(resolved.fills).toHaveLength(emphasis === "muted" ? 0 : 1)
        expect(resolved.strokes).toHaveLength(emphasis === "muted" ? 1 : 0)
      }
  })

  it("fits whole icons into the same unit in styles that use functional icons", () => {
    if (style(look.id)?.icons === "none") return
    for (const emphasis of emphases) {
      const drawn = drawnPart((kit) => kit.part("pictogram-unit", { icon: "person-standing", emphasis }), look)
      const { box, resolved } = drawn.layer("Pictogram unit")
      const size = variables["part.pictogram-unit.size"]
      expect(drawn.problems).toEqual([])
      expect(drawn.icons).toEqual([])
      expect(box).toMatchObject({ w: size, h: size })
      expect(resolved.geometry).toMatchObject({ kind: "icon", name: "lucide/person-standing" })
      expect(resolved.stroke?.weight).toBe(variables["part.pictogram-unit.edge"])
    }
  })

  it("preserves the same value width at both ends of a curved ribbon", () => {
    for (const [from, to] of [
      [0, 0.5],
      [0.5, 0],
      [0.25, 0.25],
    ] as const)
      for (const share of [0.125, 0.25]) {
        const drawn = drawnPart((kit) => kit.part("ribbon", { from, to, share }), look)
        const {
          box: { w, h },
          resolved,
        } = drawn.layer("Ribbon")
        expect(drawn.problems).toEqual([])
        expect(resolved.geometry).toMatchObject({
          kind: "path",
          d: `M0 ${from * h}C${w / 2} ${from * h} ${w / 2} ${to * h} ${w} ${to * h}L${w} ${(to + share) * h}C${w / 2} ${(to + share) * h} ${w / 2} ${(from + share) * h} 0 ${(from + share) * h}Z`,
        })
      }
  })

  it("covers the value axis under a double slash in either orientation", () => {
    for (const orientation of ["horizontal", "vertical"]) {
      const drawn = drawnPart((kit) => kit.part("axis-break", { orientation }), look)
      const { box, resolved } = drawn.layer("Axis break")
      const slashes = drawn.layer("Axis break slashes").resolved
      const horizontal = orientation === "horizontal"
      const length = variables["part.axis-break.length"]
      const span = variables["part.axis-break.span"]
      expect(drawn.problems).toEqual([])
      expect(box).toMatchObject({ w: horizontal ? length : span, h: horizontal ? span : length })
      expect(resolved.fills[0]).toMatchObject({ color: look.theme.colors.background })
      expect(slashes.geometry).toMatchObject({ kind: "path", d: expect.stringMatching(/^M[^M]+L[^M]+M[^M]+L/) })
      expect(slashes.stroke?.weight).toBe(variables["part.axis-break.weight"])
    }
  })

  it("runs a spoke from the common centre to its caption on either side", () => {
    for (const side of ["left", "right", "above", "below"]) {
      const across = side === "left" ? 0.25 : 0.75
      const down = side === "below" ? 0.75 : 0.25
      const drawn = drawnPart((kit) => kit.part("spoke-axis", { text: "Coverage", x: across, y: down, side }), look)
      const {
        box: { x, y, w, h },
      } = drawn.layer("Spoke axis")
      const { box: caption, stored } = drawn.layer("Spoke axis label")
      const end = { x: x + w * across, y: y + h * down }
      expect(drawn.problems).toEqual([])
      const spoke = drawn.layer("Spoke axis line")
      expect(spoke.resolved.geometry).toMatchObject({ kind: "line" })
      expect(spoke.box.x).toBeCloseTo(Math.min(x + w / 2, end.x))
      expect(spoke.box.y).toBeCloseTo(Math.min(y + h / 2, end.y))
      expect(spoke.box.w).toBeCloseTo(w / 4)
      expect(spoke.box.h).toBeCloseTo(h / 4)
      expect(propOf(stored, "text")?.chars).toBe("Coverage")
      if (side === "left") expect(caption.x + caption.w).toBeCloseTo(end.x)
      if (side === "right") expect(caption.x).toBeCloseTo(end.x)
      if (side === "above") expect(caption.y + caption.h).toBeCloseTo(end.y)
      if (side === "below") expect(caption.y).toBeCloseTo(end.y)
    }
  })
})

it("refuses a ribbon whose band extends outside its plotting envelope", () => {
  const kit = kitFor({ name: "Sample" })
  expect(() => kit.part("ribbon", { from: 0.9, share: 0.2 })).toThrow("source")
  expect(() => kit.part("ribbon", { to: 0.9, share: 0.2 })).toThrow("destination")
})
