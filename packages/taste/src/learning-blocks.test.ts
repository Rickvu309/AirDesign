import { doomFromTree, propOf } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { block, formats, styles } from "./index.js"
import { layersOf } from "./testing/layers.js"

const deck = { theme: styles[0]!.theme, size: formats[0]!.size }
const draw = (name: string, props: unknown = {}) => block(name, props, deck)

describe("learning and funding blocks", () => {
  it("asks for an observable objective and redirects an overlong list", () => {
    expect(() => draw("learning-objectives", { objectives: ["Know the process", "Count the errors"] })).toThrow(
      /observable action/,
    )
    expect(() =>
      draw("learning-objectives", { objectives: Array.from({ length: 7 }, (_, at) => `Count batch ${at + 1}`) }),
    ).toThrow(/separate slide/)
  })

  it("presents independent learning objectives as bullets", () => {
    const drawn = JSON.stringify(draw("learning-objectives"))
    expect(drawn.match(/"list":"bullet"/g)).toHaveLength(3)
  })

  it("numbers ordered learning objectives consecutively", () => {
    const drawn = draw("learning-objectives", { marker: "number" })
    const grown = doomFromTree({ ...deck, slides: [{ children: [drawn] }] })
    const objectives = [...grown.doom.nodes.values()].filter((node) => propOf(node, "name")?.startsWith("Objective: "))
    const numbers = objectives.map((node) => propOf(node, "text")?.paras[0])
    expect(numbers.map((para) => [para?.list, para?.startAt ?? 1])).toEqual([
      ["number", 1],
      ["number", 2],
      ["number", 3],
    ])
  })

  it("reveals only a supplied answer and emphasizes a negative in the stem", () => {
    const stem = "Which field does not belong in the sales file?"
    expect(JSON.stringify(draw("quiz-question", { stem }))).toContain("does NOT belong")
    expect(JSON.stringify(draw("quiz-question"))).not.toContain("Correct answer")
    expect(JSON.stringify(draw("quiz-question", { answerKey: "B" }))).toContain("Correct answer")
    expect(() => draw("quiz-question", { answerKey: "E" })).toThrow(/existing choice/)
    expect(() => draw("quiz-question", { alternatives: ["Cost", "Revenue", "None of the above"] })).toThrow(
      /independent/,
    )
  })

  it("shows the raise in the donut and reconciles it in the Total row", () => {
    const drawn = JSON.stringify(draw("use-of-funds", { raiseLabel: "Series A raise" }))
    expect(drawn).toContain("Series A raise")
    expect(drawn).toContain('"name":"Total rule"')
    expect(drawn).toContain("1,200,000 · 100%")
  })

  it("keeps the amounts and their shares on one line in Midnight", () => {
    const midnight = styles.find(({ id }) => id === "midnight")!
    const amounts = layersOf("use-of-funds", midnight.theme, formats[0]!).filter(
      ({ name }) => name === "Amount and share",
    )
    expect(amounts.map(({ lines }) => lines)).toEqual([1, 1, 1, 1, 1])
  })

  it("reconciles currency in minor units and names the remainder", () => {
    const raise = { currency: "USD", raiseAmount: 0.3 }
    const allocations = [
      ["Training", 0.1],
      ["Equipment", 0.2],
    ]
    expect(JSON.stringify(draw("use-of-funds", { ...raise, allocations }))).not.toContain("Unallocated")
    expect(JSON.stringify(draw("use-of-funds", { ...raise, raiseAmount: 0.4, allocations }))).toContain("Unallocated")
    expect(() => draw("use-of-funds", { ...raise, raiseAmount: 0.29, allocations })).toThrow(/exceed/)
    expect(() => draw("use-of-funds", { ...raise, allocations: [] })).toThrow(/the ask/)
  })
})
