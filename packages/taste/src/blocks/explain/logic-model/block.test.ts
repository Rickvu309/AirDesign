import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"
import { layersOf } from "../../../testing/layers.js"
import { logicModel } from "./testing/measure.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const theme = styles[0]!.theme
const format = formats[1]!
const deck = { theme, size: format.size }

it("draws four or five linked roles and labels both groups", () => {
  const layers = layersOf("logic-model", theme, format)
  expect(layers.find(({ name }) => name === "Heading")?.chars).toBe("Retrofit grants aim to cut fuel poverty")
  expect(logicModel["logic-model-stages"](layers)).toEqual([5])
  expect(logicModel["logic-model-planned-slots"](layers)).toEqual([40])
  expect(layers.find(({ name }) => name === "Assumptions title")?.chars).toBe("Assumptions")
  expect(layers.find(({ name }) => name === "Planned work")?.chars).toBe("Planned work")
  expect(layers.find(({ name }) => name === "Intended results")?.chars).toBe("Intended results")
})

it("leaves missing results visible", () => {
  const props = {
    inputs: ["Funds"],
    activities: ["Visit homes"],
    outputs: [],
    outcomes: [],
    impact: [],
    assumptions: "",
  }
  expect(() => block("logic-model", props, deck)).not.toThrow()
  const model = block("logic-model", props, deck)
  expect(JSON.stringify(model)).toContain("Outcome to define")
})

it.each(styles)("draws four entries per stage, a long entry and an assumption in $id", ({ theme }) => {
  const entries = ["Project funds", "Energy advisers", "Home insulation supplies", "Shared infrastructure"]
  expect(() =>
    block(
      "logic-model",
      {
        inputs: entries,
        activities: ["Assess homes", "Audit heating systems", "Fund insulation", "Track household bills"],
        outputs: ["Energy plans", "Heating audits", "Homes insulated", "Bill assessments"],
        outcomes: ["Less heat loss", "Lower bills", "Fewer cold rooms", "Higher tenant satisfaction"],
        impact: ["Less fuel poverty", "Warmer homes", "Better health", "Lower emissions"],
      },
      { ...deck, theme, room: { w: 1210, h: 560 } },
    ),
  ).not.toThrow()
})

it.each([
  [
    "a fifth entry",
    { outputs: Array.from({ length: 5 }, (_, at) => `Output ${String(at + 1)}`) },
    { field: "outputs", code: "block-count", note: /5 entries are more than the 4 Outputs reads/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("logic-model", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("logic-model", {}).notes).toEqual([])
  expect(
    notedDraw("logic-model", { outputs: Array.from({ length: 20 }, (_, at) => `Output ${String(at + 1)}`) }).refused,
  ).toMatch(/^box: .*px/)
})
