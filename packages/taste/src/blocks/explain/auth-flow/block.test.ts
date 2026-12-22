import { expect, it } from "vitest"
import { notedDraw } from "../../../testing/noted-draw.js"

import { blockOf } from "../../../index.js"

type Step = { readonly from: string; readonly to: string; readonly does: string }
const props = blockOf("auth-flow")!.props
const steps = props.steps!.default as readonly Step[]
const parts = props.parts!.default as readonly object[]
const zones = props.zones!.default as readonly object[]

it("draws the sample with no note, and notes more steps and participants than a flow reads well with", () => {
  expect(notedDraw("auth-flow", {}).notes).toEqual([])
  const long = notedDraw("auth-flow", { steps: [...steps, ...steps.slice(2, 4), ...steps.slice(2, 4)] })
  expect(long.notes).toEqual([{ field: "steps", code: "block-count", note: expect.stringContaining("10 steps") }])
  expect(long.refused).toMatch(/^steps: .*use up to \d+ steps on one slide/)
  const extra = [1, 2].map((at) => ({
    name: `Extra ${String(at)}`,
    layer: `Domain ${String(at)}`,
    type: "Client",
    technology: "Go",
    does: "Waits",
  }))
  const wide = notedDraw("auth-flow", {
    parts: [...parts, ...extra],
    zones: [...zones, ...extra.map(({ layer }) => ({ name: layer, icon: "" }))],
    steps: steps.slice(0, 4).filter((_, at) => at !== 1),
  })
  expect(wide.refused).toMatch(/fits beside its arrow/)
  expect(wide.notes).toEqual([{ field: "parts", code: "block-count", note: expect.stringContaining("5 participants") }])
})
