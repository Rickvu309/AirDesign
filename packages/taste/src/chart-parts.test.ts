import { describe, expect, it } from "vitest"

import { emphases } from "./tree/index.js"
import { drawnPart, looks } from "./testing/drawn-part.js"
import { variablesOf } from "./variables/index.js"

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
})
