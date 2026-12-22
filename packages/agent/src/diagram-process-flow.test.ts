import { blocks } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { blockScript, clean, type Drawing, refused, styles, wellJoined } from "./testing/diagram-drawing.js"

type Step = { readonly name: string; readonly how: string }

const sampled = blocks().find(({ name }) => name === "process-flow")!.props
const sampleSteps = sampled.steps!.default as readonly Step[]
const sampleFocus = sampled.focus!.default as string

function flowDrawn(drawing: Drawing, steps: readonly Step[], focus: string) {
  const boxes = steps.map((step) => drawing.layers.find((layer) => layer.text === step.name)!)
  const hows = boxes.map((box) => drawing.named(`${box.name} how`))
  wellJoined(boxes, drawing.lines)
  expect(drawing.lines.map((line) => [line.from, line.to])).toEqual(
    boxes.slice(1).map((box, at) => [boxes[at]!.id, box.id]),
  )
  for (const line of drawing.lines) expect(new Set(line.points.map((point) => Math.round(point.y))).size).toBe(1)
  const gaps = boxes.slice(1).map((box, at) => box.box.x - (boxes[at]!.box.x + boxes[at]!.box.w))
  for (const [at, box] of boxes.entries()) {
    expect(box.box.y, box.name).toBe(boxes[0]!.box.y)
    expect(box.box.w, box.name).toBe(boxes[0]!.box.w)
    expect(box.box.h, box.name).toBe(boxes[0]!.box.h)
    expect(hows[at]!.box.x, box.name).toBe(box.box.x)
    expect(hows[at]!.box.y, box.name).toBeGreaterThan(box.box.y + box.box.h)
    expect(hows[at]!.color, box.name).toContain("text2")
    const current = steps.findIndex((step) => step.name === focus)
    expect(box.fill, box.name).toContain(at === current ? "accent1" : "background2")
    expect(box.stroke.includes("accent1"), box.name).toBe(at === current)
    expect(box.color, box.name).not.toContain("background")
  }
  for (const gap of gaps) expect(gap).toBe(gaps[0])
  expect(gaps[0]).toBeGreaterThanOrEqual(64)
}

const longSteps = (count: number): readonly Step[] =>
  Array.from({ length: count }, (_, at) => ({
    name: `Check returned goods ${String(at + 1)}`,
    how: "The hub team checks every item against the receipt and the photos within three working days",
  }))

describe("the process flow block", () => {
  for (const style of styles)
    it(`draws its sample in ${style}: steps in one row, attached arrows in order, only the focus step light and outlined in the accent`, async () => {
      flowDrawn(await clean(style, blockScript("process-flow")), sampleSteps, sampleFocus)
    })

  for (const count of [3, 6])
    for (const style of ["consulting", "midnight"])
      it(`holds ${String(count)} steps with long names and long mechanisms in ${style}`, async () => {
        const steps = longSteps(count)
        const focus = steps[1]!.name
        flowDrawn(await clean(style, blockScript("process-flow", { steps, focus })), steps, focus)
      })

  it("gives every step the height of the tallest when one name wraps", async () => {
    const steps = [
      { name: "Take", how: "One queue" },
      { name: "Check every returned parcel against its receipt and its photos", how: "Hub team" },
      { name: "Ship", how: "Next day" },
    ]
    flowDrawn(await clean("neutral", blockScript("process-flow", { steps, focus: "Ship" })), steps, "Ship")
  })

  it("draws 2 or 7 short steps, and stops with a sentence the agent can act on for a twice-named step or a focus on no step", async () => {
    for (const count of [2, 7]) {
      const steps = Array.from({ length: count }, (_, at) => ({ name: `Step ${String(at + 1)}`, how: "" }))
      await clean("neutral", blockScript("process-flow", { steps, focus: "Step 1" }))
    }
    const twice = [...longSteps(2), longSteps(1)[0]!]
    expect(await refused(blockScript("process-flow", { steps: twice, focus: "" }))).toContain(
      'two steps are named \\"Check returned goods 1\\"',
    )
    expect(await refused(blockScript("process-flow", { focus: "Pack" }))).toContain("focus must be")
  })
})
