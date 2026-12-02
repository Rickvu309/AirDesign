import { expect, it } from "vitest"
import { block, formats, styles } from "./index.js"
import { layersOf } from "./testing/layers.js"
import { workedExample } from "./testing/measures/worked-example.js"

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
  expect(() => draw({ steps: [...steps, ...steps, ...steps, ...steps] })).toThrow(/steps.*continuation/i)
  expect(() => draw({ steps: [{ ...steps[0], equation: "x + 4 = 27 ÷ 3\n= 9" }, steps[1]] })).not.toThrow()
  expect(() => draw({ steps: [{ ...steps[0], equation: " " }, steps[1]] })).toThrow(/steps.*continuation/i)
})
