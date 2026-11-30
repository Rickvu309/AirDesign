import { describe, expect, it } from "vitest"

import { accent, centre, drawn, middle, right } from "./testing/drawn-chart.js"

const tasks = ["Checkout", "Stocking shelves", "Helping customers", "Other"]

const across = (chart: ReturnType<typeof drawn>, names: readonly string[]) =>
  names.toSorted((a, b) => chart.at(`Segment: ${a}`).x - chart.at(`Segment: ${b}`).x)

describe("the composition bar block", () => {
  it("splits one full-width bar into segments in proportion, the focus in the accent and a gap between neighbours", () => {
    const chart = drawn("composition-bar", {})
    const bar = chart.at("Bar")
    const shares = [34, 27, 21, 18]
    let start = 0
    expect(across(chart, tasks)).toEqual(tasks)
    shares.forEach((share, k) => {
      const segment = chart.at(`Segment: ${tasks[k]!}`)
      expect(segment.x).toBeCloseTo((bar.w * start) / 100)
      expect(segment.w).toBeCloseTo((bar.w * share) / 100)
      expect(segment.h).toBeCloseTo(bar.h)
      start += share
    })
    expect(right(chart.at("Segment: Other"))).toBeCloseTo(bar.w)
    expect(chart.fill("Segment: Checkout")).toEqual(accent)
    expect(tasks.slice(1).map((name) => chart.opacity(`Segment: ${name}`))).toEqual([0.4, 0.3, 0.2])
    expect(chart.node("Segment: Stocking shelves")!.stroke).toMatchObject({ sides: { l: 2 } })
    expect(chart.node("Segment: Checkout")!.stroke).toBeUndefined()
    expect(chart.problems()).toEqual([])
  })

  it("prints each value inside its segment and names each segment under it", () => {
    const chart = drawn("composition-bar", {})
    tasks.forEach((name) => {
      const segment = chart.at(`Segment: ${name}`)
      expect(centre(chart.at(`Value: ${name}`))).toBeCloseTo(centre(segment))
      expect(middle(chart.at(`Value: ${name}`))).toBeCloseTo(middle(segment))
      expect(chart.at(`Name: ${name}`).x).toBeCloseTo(segment.x)
      expect(chart.at(`Name: ${name}`).w).toBeCloseTo(segment.w)
      expect(chart.text(`Name: ${name}`).chars).toBe(name)
    })
    expect(chart.text("Value: Checkout").spans[0]).toMatchObject({ color: { var: "background" }, bold: true })
    expect(chart.text("Name: Checkout").spans).toEqual([{ end: 8, bold: true }])
  })

  it("moves a thin segment's value beside its name and keeps a natural order with five parts on an ordered scale", () => {
    const chart = drawn("composition-bar", {
      parts: [
        ["Low", 2],
        ["Medium", 59],
        ["High", 39],
      ],
      focus: "Medium",
      order: "given",
    })
    expect(across(chart, ["High", "Medium", "Low"])).toEqual(["Low", "Medium", "High"])
    expect(chart.has("Value: Low")).toBe(false)
    expect(chart.text("Name: Low").chars).toBe("2% Low")
    expect(chart.text("Name: Medium").chars).toBe("Medium")
    const scale = ["Strongly disagree", "Disagree", "Neither", "Agree", "Strongly agree"]
    const five = drawn("composition-bar", {
      parts: scale.map((name, k) => [name, [10, 15, 20, 35, 20][k]]),
      focus: "",
      order: "given",
      scale: "ordered",
    })
    expect(across(five, scale)).toEqual(scale)
    expect(scale.map((name) => five.text(`Name: ${name}`).chars)).toEqual(scale)
  })

  it("names the parts in a key in segment order when a name cannot fit under its segment", () => {
    const scale = ["Strongly disagree", "Disagree", "Neither", "Agree", "Strongly agree"]
    const chart = drawn("composition-bar", {
      parts: scale.map((name, k) => [name, [2, 14, 23, 40, 21][k]]),
      focus: "",
      order: "given",
      scale: "ordered",
    })
    expect(chart.has("Names")).toBe(false)
    expect(across(chart, scale)).toEqual(scale)
    expect(scale.map((name) => chart.text(`Name: ${name}`).chars)).toEqual(["2% Strongly disagree", ...scale.slice(1)])
    expect(chart.at("Key: Disagree").x).toBeGreaterThan(chart.at("Key: Strongly disagree").x)
    expect(chart.opacity("Swatch: Disagree")).toBe(chart.opacity("Segment: Disagree"))
    expect(chart.problems()).toEqual([])
    expect(drawn("composition-bar", {}).has("Key")).toBe(false)
  })

  it("refuses five unordered parts, shares that are not one whole and a missing share", () => {
    const five = ["A", "B", "C", "D", "E"].map((name) => [name, 20])
    expect(() => drawn("composition-bar", { parts: five, focus: "" })).toThrow(
      /composition-bar: give 2 to 4 parts; group the rest/,
    )
    expect(() =>
      drawn("composition-bar", {
        parts: [
          ["Yes", 70],
          ["No", 60],
        ],
        focus: "",
      }),
    ).toThrow(/composition-bar: the shares add up to 130%, not 100%/)
    expect(() =>
      drawn("composition-bar", {
        parts: [
          ["Yes", 70],
          ["No", null],
        ],
        focus: "",
      }),
    ).toThrow(/name an unknown share "Not stated"/)
  })
})
