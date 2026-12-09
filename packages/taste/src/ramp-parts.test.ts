import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { emphases } from "./tree/index.js"
import { kitFor } from "./parts/index.js"
import { isStrong, rampFills, ramps, rampSteps } from "./tree/index.js"
import { drawnPart, looks } from "./testing/drawn-part.js"

const cellBox = {
  sizing: { w: "fixed", h: "fixed" },
  box: { x: 0, y: 0, w: 160, h: 56, rotation: 0, flipH: false, flipV: false },
} as const

const fillOf = (stored: doom.Node) => doom.propOf(stored, "fills")?.[0]
const runColor = (stored: doom.Node) => doom.propOf(stored, "text")?.spans[0]?.color

const refusal = (name: string, props: Readonly<Record<string, unknown>>) => {
  try {
    kitFor({ name: "Sample" }).part(name, props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`${name} drew ${JSON.stringify(props)}`)
}

describe("the heat cell", () => {
  for (const look of looks)
    it(`fills from every ramp step with its value readable, alone in ${look.label} with no problems`, () => {
      for (const fill of [...rampFills, "missing" as const])
        for (const emphasis of emphases)
          for (const value of ["48%", ""]) {
            const drawn = drawnPart(
              (kit) => kit.part("heat-cell", { name: "Cell", value, fill, emphasis }, cellBox),
              look,
            )
            const label = `${fill} ${emphasis} ${value}`
            expect(drawn.problems, label).toEqual([])
            const cell = drawn.layer("Cell")
            expect(cell.box, label).toMatchObject({ w: 160, h: 56 })
            const bound = doom.propOf(cell.stored, "bound") ?? {}
            if (fill === "missing") {
              expect(fillOf(cell.stored), label).toMatchObject({ color: { var: "background" } })
              expect(doom.propOf(cell.stored, "text")?.chars, label).toBe(value === "" ? "n/a" : value)
            } else {
              expect(bound["fills.0.color"], label).toBe(`part.heat-cell.${fill.replace(" ", ".")}`)
              if (value !== "")
                expect(runColor(cell.stored), label).toEqual(
                  emphasis !== "muted" && isStrong(fill) ? { var: "background" } : undefined,
                )
            }
          }
    })

  it("leaves a missing cell blank, outlined and unfilled, when asked for no dash", () => {
    const drawn = drawnPart(
      (kit) => kit.part("heat-cell", { name: "Cell", fill: "missing", missing: "blank" }, cellBox),
      looks[0]!,
    )
    const cell = drawn.layer("Cell")
    expect(drawn.problems).toEqual([])
    expect(doom.propOf(cell.stored, "text")).toBeUndefined()
    expect(fillOf(cell.stored)).toMatchObject({ color: { var: "background" } })
    expect(doom.propOf(cell.stored, "strokes")).toHaveLength(1)
  })

  it("draws an empty cell on the surface with an outline readable against it", () => {
    for (const look of looks) {
      const drawn = drawnPart((kit) => kit.part("heat-cell", { name: "Cell", fill: "empty" }, cellBox), look)
      const cell = drawn.layer("Cell")
      expect(drawn.problems, look.label).toEqual([])
      expect(doom.propOf(cell.stored, "text"), look.label).toBeUndefined()
      expect(fillOf(cell.stored), look.label).toMatchObject({ color: { var: "background" } })
      expect(doom.propOf(cell.stored, "bound")?.["strokes.0.color"], look.label).toBe("part.heat-cell.empty")
    }
  })

  it("refuses a fill off the ramps, naming the field", () => {
    expect(refusal("heat-cell", { fill: "sequential 6" })).toMatchObject({ field: "fill" })
    expect(refusal("heat-cell", { fill: "rainbow 1" })).toMatchObject({ field: "fill" })
  })
})

describe("the color scale", () => {
  it("writes the range each step stands for in its step, on wider steps, with no end words", () => {
    const ranges = ["0–19%", "20–39%", "40–59%", "60–79%", "80–100%"]
    for (const look of looks) {
      const drawn = drawnPart(
        (kit) => kit.part("color-scale", { name: "Scale", ramp: "sequential", labels: "steps", ranges }),
        look,
      )
      expect(drawn.problems, look.label).toEqual([])
      expect(rampSteps.map((n) => doom.propOf(drawn.layer(`Scale step ${String(n)}`).stored, "text")?.chars)).toEqual(
        ranges,
      )
      const plain = drawnPart((kit) => kit.part("color-scale", { name: "Scale", ramp: "sequential" }), look)
      expect(drawn.layer("Scale steps").box.w, look.label).toBeGreaterThan(plain.layer("Scale steps").box.w)
      expect(() => drawn.layer("Scale low"), look.label).toThrow()
    }
  })

  for (const look of looks)
    it(`keys a ramp's five steps with its end words under its ends, alone in ${look.label} with no problems`, () => {
      for (const ramp of ramps)
        for (const middle of ["", "Target"])
          for (const emphasis of emphases) {
            const drawn = drawnPart(
              (kit) => kit.part("color-scale", { name: "Scale", ramp, low: "0%", middle, high: "100%", emphasis }),
              look,
            )
            const label = `${ramp} ${middle} ${emphasis}`
            expect(drawn.problems, label).toEqual([])
            const steps = rampSteps.map((n) => drawn.layer(`Scale step ${String(n)}`))
            expect(
              steps.map(({ stored }) => doom.propOf(stored, "bound")?.["fills.0.color"]),
              label,
            ).toEqual(rampSteps.map((n) => `part.heat-cell.${ramp}.${String(n)}`))
            expect(
              steps.flatMap(({ stored }) => doom.propOf(stored, "strokes") ?? []),
              label,
            ).toEqual([])
            const first = steps[0]!.box
            const last = steps.at(-1)!.box
            const ink = (name: string) => drawn.layer(name).resolved.text!.lines[0]!
            const low = drawn.layer("Scale low")
            const high = drawn.layer("Scale high")
            const bold = emphasis === "emphasised"
            for (const { stored } of [low, high])
              expect(doom.propOf(stored, "text")?.spans[0]?.bold === true, label).toBe(bold && middle === "")
            expect(low.box.x + ink("Scale low").x, label).toBeCloseTo(first.x, 0)
            expect(high.box.x + ink("Scale high").x + ink("Scale high").w, label).toBeCloseTo(last.x + last.w, 0)
            expect(low.box.y, label).toBeGreaterThan(first.y + first.h)
            if (middle !== "") {
              const centre = drawn.layer("Scale middle")
              expect(doom.propOf(centre.stored, "text")?.spans[0]?.bold === true, label).toBe(bold)
              const middleStep = steps[2]!.box
              expect(centre.box.x + ink("Scale middle").x + ink("Scale middle").w / 2, label).toBeCloseTo(
                middleStep.x + middleStep.w / 2,
                0,
              )
            }
          }
    })
})
