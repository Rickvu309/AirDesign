import { expect, it } from "vitest"
import * as doom from "@airdesign/doom"
import { block, fitMeasure, formats, problemRules, style, styles, variablesOf } from "../../../index.js"
import { layersOf } from "../../../testing/layers.js"
import { workedExample } from "./testing/measure.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const { theme } = styles[0]!
const format = formats[0]!
const draw = (props: object = {}) => block("worked-example", props, { theme, size: format.size })
const steps = [
  { equation: "x + 4 = 9", operation: "Divide both sides by 3" },
  { equation: "x = 5", operation: "Subtract 4 from both sides" },
]

it("numbers the transformations and ends with a checked result", () => {
  const layers = layersOf("worked-example", theme, format)
  const words = layers.flatMap(({ chars }) => chars ?? [])
  expect(words).toContain("5(y + 2) = 3(y + 2) + 8")
  expect(words).toContain("y = 2")
  expect(words).toContain("Subtract 3y from both sides")
  expect(words).toContain("Subtract 10 from both sides")
  expect(words).toContain("Check: 5(2 + 2) = 20 and 3(2 + 2) + 8 = 20")
  expect(words).not.toContain("Why does this step change the answer?")
  expect(workedExample["worked-example-work-row-pitch"](layers)[0]).toBeGreaterThanOrEqual(1.6)
})

it("supports two to six operations, explicit continuation and a discussion step", () => {
  expect(() => draw({ steps, errorStep: "x + 4 = 24" })).not.toThrow()
  expect(() => draw({ steps: [...steps, ...steps, ...steps] })).not.toThrow()
  expect(() => draw({ steps: [{ ...steps[0], equation: "x + 4 = 27 ÷ 3\n= 9" }, steps[1]] })).not.toThrow()
  expect(() => draw({ steps: [{ ...steps[0], equation: " " }, steps[1]] })).toThrow(/steps.*continuation/i)
})

it("draws a four-step binary search an agent was refused for, now that its words are measured as House paints them", () => {
  const house = style("house")!.theme
  const variables = variablesOf(house, format.size)
  const tree = block(
    "worked-example",
    {
      heading: "Binary search finds 80 by halving the range",
      problem: "Sorted list of 16 values: 2, 5, 9, 14, 21, 26, 30, 37, 41, 48, 52, 60, 66, 71, 80, 85. Find 80.",
      steps: [
        { equation: "Range 1–16: 16 values", operation: "Middle is value 8, which is 37. 80 is larger, so keep 9–16" },
        { equation: "Range 9–16: 8 values", operation: "Middle is value 12, which is 60. 80 is larger, so keep 13–16" },
        {
          equation: "Range 13–16: 4 values",
          operation: "Middle is value 14, which is 71. 80 is larger, so keep 15–16",
        },
        { equation: "Range 15–16: 2 values", operation: "Middle is value 15, which is 80. Found in 4 checks" },
      ],
      check: "16 → 8 → 4 → 2 values. Worst case for 16 values is 5 checks, down to one value.",
    },
    { theme: house, size: format.size },
  )
  const box = (tree.props as { box: doom.Box }).box
  const grown = doom.doomFromTree({
    theme: house,
    size: format.size,
    slides: [{ children: [{ ...tree, props: { ...(tree.props as object), box: { ...box, x: 0, y: 0 } } }] }],
  })
  const [root] = doom.resolveSlide(grown.doom, grown.slides[0]!, fitMeasure)
  expect(root!.box.h).toBeLessThanOrEqual(Number(variables["layout.region.body.h"]))
  expect(doom.layoutProblems(grown.doom, grown.slides, fitMeasure, problemRules)).toEqual([])
})

it.each([
  [
    "one step",
    { steps: Array.from({ length: 1 }, (_, at) => ({ equation: `y = ${String(at)}`, operation: "Add one" })) },
    { field: "steps", code: "block-count", note: /shows no method/ },
  ],
  [
    "a seventh step",
    { steps: Array.from({ length: 7 }, (_, at) => ({ equation: `y = ${String(at)}`, operation: "Add one" })) },
    { field: "steps", code: "block-count", note: /7 steps are more than the 6 .* continuation/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("worked-example", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("worked-example", {}).notes).toEqual([])
  expect(
    notedDraw("worked-example", {
      steps: Array.from({ length: 20 }, (_, at) => ({ equation: `y = ${String(at)}`, operation: "Add one" })),
    }).refused,
  ).toMatch(/^box: .*px/)
})
