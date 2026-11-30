import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { emphases } from "./block-props.js"
import { kitFor } from "./parts/index.js"
import { stepForms } from "./parts/step-indicator.js"
import { drawnPart, looks } from "./testing/drawn-part.js"
import { variablesOf } from "./variables.js"

const charsOf = (stored: doom.Node) => doom.propOf(stored, "text")?.chars
const fillOf = (stored: doom.Node) => doom.propOf(stored, "fills")?.[0]
const strokesOf = (stored: doom.Node) => doom.propOf(stored, "strokes") ?? []

const refusal = (props: Readonly<Record<string, unknown>>) => {
  try {
    kitFor({ name: "Sample" }).part("step-indicator", props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`step-indicator drew ${JSON.stringify(props)}`)
}

describe("the step indicator", () => {
  for (const look of looks)
    it(`draws every form, position and emphasis alone in ${look.label} with no problems`, () => {
      for (const form of stepForms)
        for (const emphasis of emphases)
          for (const [steps, at] of [
            [2, 1],
            [4, 3],
            [7, 7],
            [9, 1],
          ] as const) {
            const drawn = drawnPart(
              (kit) => kit.part("step-indicator", { name: "Steps", steps, at, form, emphasis }),
              look,
            )
            const said = `${form} ${emphasis} ${String(at)} of ${String(steps)}`
            expect(drawn.problems, said).toEqual([])
            expect(charsOf(drawn.layer("Steps words").stored), said).toBe(`Step ${String(at)} of ${String(steps)}`)
            const marks = Array.from({ length: steps }, (_, index) => drawn.layer(`Steps ${String(index + 1)}`).box)
            for (const [index, mark] of marks.slice(1).entries())
              expect(mark.x, said).toBeGreaterThan(marks[index]!.x + marks[index]!.w)
            const middle = (box: doom.Box) => box.y + box.h / 2
            for (const mark of marks) expect(Math.abs(middle(mark) - middle(marks[0]!)), said).toBeLessThan(1)
          }
    })

  it("marks done steps by fill, the current step by shape, and later steps by an outline, never by colour alone", () => {
    const look = looks[0]!
    const variables = variablesOf(look.theme, look.format.size)
    const dots = drawnPart((kit) => kit.part("step-indicator", { name: "Steps", steps: 4, at: 2 }), look)
    const [done, current, later] = ["Steps 1", "Steps 2", "Steps 3"].map((name) => dots.layer(name))
    const dot = Number(variables["part.step-indicator.dot"])
    expect(done!.box).toMatchObject({ w: dot, h: dot })
    expect(fillOf(done!.stored)).toMatchObject({ kind: "solid" })
    expect(current!.box.w).toBeGreaterThan(dot)
    expect(current!.box.h).toBe(dot)
    expect(later!.box).toMatchObject({ w: dot, h: dot })
    expect(doom.propOf(later!.stored, "fills") ?? []).toEqual([])
    expect(strokesOf(later!.stored)).toHaveLength(1)

    const numbers = drawnPart(
      (kit) => kit.part("step-indicator", { name: "Steps", steps: 4, at: 2, form: "numbers" }),
      look,
    )
    const side = Number(variables["part.step-indicator.number"])
    for (const name of ["Steps 1", "Steps 2", "Steps 3", "Steps 4"])
      expect(numbers.layer(name).box).toMatchObject({ w: side, h: side })
    expect(numbers.layers.map(({ name }) => name)).toContain("Steps 1 tick")
    expect(numbers.layers.map(({ name }) => name)).not.toContain("Steps 2 tick")
    expect(charsOf(numbers.layer("Steps 2").stored)).toBe("2")
    expect(charsOf(numbers.layer("Steps 3").stored)).toBe("3")
    expect(fillOf(numbers.layer("Steps 2").stored)).toMatchObject({ color: { var: "accent1" } })
    expect(doom.propOf(numbers.layer("Steps 3").stored, "fills") ?? []).toEqual([])
    expect(strokesOf(numbers.layer("Steps 3").stored)).toHaveLength(1)
  })

  it("names the position in words before the marks, as the progress tracker card asks", () => {
    const drawn = drawnPart(
      (kit) => kit.part("step-indicator", { name: "Steps", steps: 5, at: 2, noun: "Stage" }),
      looks[0]!,
    )
    expect(charsOf(drawn.layer("Steps words").stored)).toBe("Stage 2 of 5")
    expect(drawn.layer("Steps words").box.x).toBeLessThan(drawn.layer("Steps 1").box.x)
  })

  it("greys every mark and the words when muted, and keeps the current step's shape", () => {
    const look = looks[0]!
    const drawn = drawnPart(
      (kit) => kit.part("step-indicator", { name: "Steps", steps: 3, at: 2, emphasis: "muted" }),
      look,
    )
    expect(fillOf(drawn.layer("Steps 1").stored)).toMatchObject({ color: { var: "text2" } })
    expect(fillOf(drawn.layer("Steps 2").stored)).toMatchObject({ color: { var: "text2" } })
    expect(drawn.layer("Steps 2").box.w).toBeGreaterThan(drawn.layer("Steps 1").box.w)
    expect(doom.propOf(drawn.layer("Steps words").stored, "text")?.spans[0]?.color).toEqual({ var: "text2" })
  })

  it("refuses fewer than two steps and a position past the last step, naming the field", () => {
    expect(refusal({ steps: 1, at: 1 })).toMatchObject({ field: "steps" })
    expect(refusal({ steps: 3, at: 4 })).toMatchObject({ field: "at" })
    expect(refusal({ steps: 10 })).toMatchObject({ field: "steps" })
    expect(refusal({ noun: "" })).toMatchObject({ field: "noun" })
    expect(refusal({ steps: 3, at: 2, labels: ["Plan", "Build"] })).toMatchObject({ field: "labels" })
  })

  it("sets each step's name and whether it is done under its mark when the steps are named, joined on one rail", () => {
    for (const look of looks) {
      const drawn = drawnPart(
        (kit) =>
          kit.part("step-indicator", {
            name: "Steps",
            steps: 4,
            at: 3,
            form: "numbers",
            labels: ["Diagnose", "Design", "Build", "Roll out"],
          }),
        look,
      )
      expect(drawn.problems, look.label).toEqual([])
      expect(charsOf(drawn.layer("Steps words").stored)).toBe("Step 3 of 4")
      const labels = ["Diagnose", "Design", "Build", "Roll out"]
      expect(labels.map((label) => charsOf(drawn.layer(`Steps name: ${label}`).stored))).toEqual([
        "Diagnose",
        "Design",
        "Build",
        "Roll out",
      ])
      expect(labels.map((label) => charsOf(drawn.layer(`Steps stage: ${label}`).stored))).toEqual([
        "Done",
        "Done",
        "In progress",
        "Not started",
      ])
      const marks = [1, 2, 3, 4].map((step) => drawn.layer(`Steps ${String(step)}`).box)
      const names = labels.map((label) => drawn.layer(`Steps name: ${label}`).box)
      marks.forEach((mark, at) => {
        expect(Math.abs(mark.x - names[at]!.x), look.label).toBeLessThan(1)
        expect(mark.y + mark.h, look.label).toBeLessThanOrEqual(names[at]!.y)
      })
      expect(drawn.layers.map(({ name }) => name).filter((name) => name.endsWith(" rail"))).toEqual([
        "Steps 1 rail",
        "Steps 2 rail",
        "Steps 3 rail",
      ])
      expect(drawn.layer("Steps words").box.y).toBeLessThan(marks[0]!.y)
    }
  })
})
