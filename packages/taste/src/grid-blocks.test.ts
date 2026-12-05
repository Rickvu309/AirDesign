import { describe, expect, it } from "vitest"
import { block, formats, styles } from "./index.js"
import { isText, layersOf } from "./testing/layers.js"

const format = formats[0]!
const theme = styles[0]!.theme
const deck = { theme, size: format.size }

describe("scenario, classification and teaching grids", () => {
  it("identifies the base case and keeps zero distinct from an unavailable outcome", () => {
    const layers = layersOf("sensitivity-table", theme, format)
    expect(layers.find(({ name }) => name === "Base case outline")?.stroke).toBeGreaterThan(0)
    expect(layers.find(({ name }) => name === "Base case key")?.chars).toContain("Base case")
    expect(layers.find(({ name }) => name === "Unavailable key")).toBeUndefined()
    const group = layers.find(({ name }) => name === "Column assumption group")!
    const stub = layers.find(({ name }) => name === "Row assumption")!
    const grid = layers.find(({ name }) => name === "Scenarios")!
    expect(group.box.x).toBe(stub.box.x + stub.box.w)
    expect(group.box.x + group.box.w).toBeCloseTo(grid.box.x + grid.box.w)
    const props = {
      rowValues: [8, 9],
      columnValues: [1, 2],
      outcomes: [
        [0, null],
        [10, 11],
      ],
      baseRow: 8,
      baseColumn: 1,
    }
    const drawn = JSON.stringify(block("sensitivity-table", props, deck))
    expect(drawn).toContain('"chars":"0.00"')
    expect(drawn).toContain('"chars":"n/a"')
    expect(drawn).toContain("n/a = unavailable")
    expect(() => block("sensitivity-table", { ...props, rowValues: [8, 8] }, deck)).toThrow(/strict/i)
    expect(() => block("sensitivity-table", { ...props, columnValues: [2, 1] }, deck)).toThrow(/strict/i)
    expect(() => block("sensitivity-table", { ...props, baseColumn: 2 }, deck)).toThrow(/available/i)
  })

  it("prints each sensitivity axis at one precision and aligns its numbers to the right", () => {
    const layers = layersOf("sensitivity-table", theme, format).filter(isText)
    const stubs = layers.filter(({ name }) => name.startsWith("Stub: "))
    const columns = layers.filter(({ name }) => name.startsWith("Column: "))
    expect(stubs.map(({ chars }) => chars)).toEqual(["7.0", "7.5", "8.0", "8.5", "9.0"])
    expect(columns.map(({ chars }) => chars)).toEqual(["1.0", "1.5", "2.0", "2.5", "3.0"])
    for (const { right, box } of stubs) expect(right).toBeCloseTo(box.x + box.w)
  })

  it("uses the same classes on both axes and prints counts including zero", () => {
    const layers = layersOf("confusion-matrix", theme, format)
    for (const label of ["Billing", "Returns", "Shipping"])
      expect(layers.filter(({ chars }) => chars === label)).toHaveLength(2)
    expect(layers.filter(({ name }) => name.startsWith("Count: "))).toHaveLength(9)
    expect(layers.filter(({ name }) => name.startsWith("Ticket count scale range")).map(({ chars }) => chars)).toEqual([
      "0–199",
      "200–399",
      "400–599",
      "600–780",
    ])
    const predicted = layers.find(({ name }) => name === "Predicted axis")!
    const rule = layers.find(({ name }) => name === "Rule: Predicted class")!
    expect(rule.box.x).toBe(predicted.box.x)
    expect(rule.box.w).toBe(predicted.box.w)
    expect(layers.find(({ name }) => name === "Count: Billing / Shipping")?.chars).toBe("0")
    const focused = layers.filter(({ name, stroke }) => name === "Fill" && stroke !== undefined)
    expect(focused.map(({ parent }) => layers.find(({ id }) => id === parent)?.name)).toEqual([
      "Heat: Count: Shipping / Returns",
    ])
    expect(() =>
      block(
        "confusion-matrix",
        {
          counts: [
            [1, -1],
            [0, 2],
          ],
          classes: ["A", "B"],
        },
        deck,
      ),
    ).toThrow(/nonnegative/i)
    expect(() => block("confusion-matrix", { classes: ["A", "B"] }, deck)).toThrow(/one count per/i)
  })

  it("sums the activity minutes and leaves the total open if any time is missing", () => {
    const layers = layersOf("lesson-plan", theme, format)
    expect(layers.find(({ name }) => name === "Lesson total")?.chars).toBe("45\u00a0min total")
    expect(
      layers
        .filter(({ name }) => name === "Activity")
        .map(({ chars }) => chars)
        .slice(0, 3),
    ).toEqual([
      "Introduce the feedback model",
      "Model a feedback conversation",
      "Practice a feedback conversation in pairs",
    ])
    const activities = [
      { activity: "Introduce the method", minutes: 5 },
      { activity: "Explain the answer aloud", minutes: null },
    ]
    const drawn = JSON.stringify(block("lesson-plan", { activities }, deck))
    expect(drawn).toContain('"chars":"Time TBD"')
    expect(drawn).not.toContain("Lesson total")
    expect(() => block("lesson-plan", { activities, sessionMinutes: 4 }, deck)).toThrow(/budget/i)
  })
})
