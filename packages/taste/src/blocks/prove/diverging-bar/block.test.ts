import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { centre, drawn, middle, right } from "../../../testing/drawn-chart.js"
import { notesOf } from "../../../tree/index.js"

const answers = ["Strongly disagree", "Disagree", "Neither", "Agree", "Strongly agree"]
const ramp = (step: number) => ({ color: { var: `part.segment.diverging.${String(step)}` } })

const downward = (chart: ReturnType<typeof drawn>, names: readonly string[]) =>
  names.toSorted((a, b) => middle(chart.at(`Name: ${a}`)) - middle(chart.at(`Name: ${b}`)))

const fillOf = (chart: ReturnType<typeof drawn>, layer: string) => {
  const bound = doom.propOf(chart.node(layer)!, "bound") ?? {}
  return { color: { var: bound["fills.0.color"] } }
}

describe("the diverging bar block", () => {
  it("runs the ordered scale through the neutral middle", () => {
    const chart = drawn("diverging-bar", {})
    const line = centre(chart.at("Middle line"))
    const at = (answer: string) => chart.at(`Segment: ${answer} in Digital`)
    expect(right(at("Disagree"))).toBeCloseTo(at("Neither").x, 0)
    expect(right(at("Strongly disagree"))).toBeCloseTo(at("Disagree").x)
    expect(at("Agree").x).toBeCloseTo(right(at("Neither")), 0)
    expect(at("Strongly agree").x).toBeCloseTo(right(at("Agree")))
    expect(centre(at("Neither"))).toBeCloseTo(line, 0)
    const unit = at("Agree").w / 46
    expect(at("Strongly disagree").w).toBeCloseTo(3 * unit)
    expect(at("Neither").w).toBeCloseTo(17 * unit)
    expect(chart.problems()).toEqual([])
  })

  it("colours each side as one ramp, strongest at the ends and lightest next to the line, the neutral grey", () => {
    const chart = drawn("diverging-bar", {})
    const steps = { "Strongly disagree": 1, Disagree: 2, Neither: 3, Agree: 4, "Strongly agree": 5 }
    for (const [answer, step] of Object.entries(steps))
      expect(fillOf(chart, `Segment: ${answer} in Housing`)).toEqual(ramp(step))
  })

  it("names the answers in a key above the bars in scale order", () => {
    const chart = drawn("diverging-bar", {})
    const order = answers
    const across = order.map((answer) => chart.at(`Key: ${answer}`).x)
    expect(across).toEqual(across.toSorted((a, b) => a - b))
    for (const answer of answers) expect(chart.text(`Answer: ${answer}`).chars).toBe(answer)
  })

  it("reads a fallback key in the order of the supplied scale", () => {
    const chart = drawn("diverging-bar", {
      answers: ["Never", "Sometimes", "Regularly"],
      neutral: "Sometimes",
      rows: [
        ["North", [1, 10, 89]],
        ["South", [1, 40, 59]],
      ],
      total: "",
    })
    const order = ["Never", "Sometimes", "Regularly"]
    const across = order.map((answer) => chart.at(`Key: ${answer}`).x)
    expect(across).toEqual(across.toSorted((a, b) => a - b))
  })

  it("puts the total row first, set apart, and sorts the rest by their positive share", () => {
    const chart = drawn("diverging-bar", {})
    const rows = ["All staff", "Digital", "Finance", "Planning", "Housing", "Customer service"]
    expect(downward(chart, rows)).toEqual(rows)
    expect(chart.has("Total rule")).toBe(true)
    const negative = drawn("diverging-bar", { order: "negative" })
    expect(downward(negative, rows)).toEqual([
      "All staff",
      "Customer service",
      "Housing",
      "Planning",
      "Finance",
      "Digital",
    ])
    const given = drawn("diverging-bar", { order: "given", total: "" })
    expect(given.has("Total rule")).toBe(false)
  })

  it("prints each share inside its segment when the segment can hold it and leaves thin ones unlabelled", () => {
    const chart = drawn("diverging-bar", {})
    expect(chart.text("Value: Agree in Digital").chars).toBe("46%")
    expect(centre(chart.at("Value: Agree in Digital"))).toBeCloseTo(centre(chart.at("Segment: Agree in Digital")))
    expect(chart.has("Value: Strongly disagree in Digital")).toBe(false)
    expect(chart.text("Value: Strongly disagree in Planning").chars).toBe("6%")
  })

  it("draws a row with nothing on the negative side of the neutral, and notes shares that do not add to 100", () => {
    const chart = drawn("diverging-bar", {
      total: "",
      rows: [
        ["Site A", [0, 0, 10, 60, 30]],
        ["Site B", [10, 20, 20, 30, 19]],
      ],
    })
    expect(chart.has("Segment: Disagree in Site A")).toBe(false)
    expect(chart.at("Segment: Agree in Site A").x).toBeCloseTo(right(chart.at("Segment: Neither in Site A")), 0)
    expect(chart.text("Note").chars.replace(/\s/g, " ")).toBe("Figures may not sum to 100% due to rounding.")
    expect(drawn("diverging-bar", {}).has("Note")).toBe(false)
  })

  it("draws a scale with no neutral answer split evenly about the line", () => {
    const chart = drawn("diverging-bar", {
      answers: ["Disagree", "Agree"],
      neutral: "",
      total: "",
      rows: [
        ["North", [35, 65]],
        ["South", [52, 48]],
      ],
    })
    expect(right(chart.at("Segment: Disagree in North"))).toBeCloseTo(centre(chart.at("Middle line")), 0)
    expect(fillOf(chart, "Segment: Disagree in North")).toEqual(ramp(1))
    expect(fillOf(chart, "Segment: Agree in North")).toEqual(ramp(5))
    expect(chart.problems()).toEqual([])
  })

  it("refuses a long scale, uneven sides, rows that do not match the answers and unknown names", () => {
    const seven = ["Very poor", "Poor", "Fairly poor", "Neither", "Fairly good", "Good", "Very good"]
    expect(() => drawn("diverging-bar", { answers: seven })).toThrow(/diverging-bar: answers must be .*at most five/)
    expect(() => drawn("diverging-bar", { answers: ["Poor", "Neither", "Good", "Very good"] })).toThrow(
      /diverging-bar: give as many negative answers as positive/,
    )
    const short = [
      ["North", [10, 20, 70]],
      ["South", [10, 20, 20, 30, 20]],
    ]
    expect(() => drawn("diverging-bar", { rows: short, total: "" })).toThrow(
      /diverging-bar: give each row one share of zero or more per answer, 5 shares/,
    )
    expect(() => drawn("diverging-bar", { neutral: "Unsure" })).toThrow(/diverging-bar: neutral must be "" or one of/)
    expect(() => drawn("diverging-bar", { total: "Everyone" })).toThrow(/diverging-bar: total must be "" or one of/)
    const many = Array.from({ length: 21 }, (_, i) => [`Team ${String(i + 1)}`, [10, 10, 20, 40, 20]])
    expect(() => drawn("diverging-bar", { rows: many, total: "" })).toThrow(/diverging-bar: at .*overlaps/)
  })

  it("notes one row and draws it", () => {
    expect(notesOf(() => drawn("diverging-bar", {}))).toEqual([])
    let chart: ReturnType<typeof drawn> | undefined
    expect(
      notesOf(() => (chart = drawn("diverging-bar", { rows: [["North", [10, 10, 20, 40, 20]]], total: "" }))),
    ).toEqual([{ field: "rows", code: "block-count", note: expect.stringContaining("1 row is fewer than the 2") }])
    expect(chart!.problems()).toEqual([])
  })
})
