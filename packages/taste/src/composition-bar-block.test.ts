import { describe, expect, it } from "vitest"

import { accent, centre, drawn, middle, right } from "./testing/drawn-chart.js"

describe("the composition bar block", () => {
  it("splits one full-width bar into segments in proportion, the focus in the accent and a gap between neighbours", () => {
    const chart = drawn("composition-bar", {})
    const bar = chart.at("Bar")
    const shares = [34, 27, 21, 18]
    let start = 0
    shares.forEach((share, k) => {
      const segment = chart.at(`Segment ${String(k + 1)}`)
      expect(segment.x).toBeCloseTo((bar.w * start) / 100)
      expect(segment.w).toBeCloseTo((bar.w * share) / 100)
      expect(segment.h).toBeCloseTo(bar.h)
      start += share
    })
    expect(right(chart.at("Segment 4"))).toBeCloseTo(bar.w)
    expect(chart.fill("Segment 1")).toEqual(accent)
    expect([2, 3, 4].map((k) => chart.opacity(`Segment ${String(k)}`))).toEqual([0.4, 0.3, 0.2])
    expect(chart.node("Segment 2")!.stroke).toMatchObject({ sides: { l: 2 } })
    expect(chart.node("Segment 1")!.stroke).toBeUndefined()
    expect(chart.problems()).toEqual([])
  })

  it("prints each value inside its segment and names each segment under it", () => {
    const chart = drawn("composition-bar", {})
    ;["Checkout", "Stocking shelves", "Helping customers", "Other"].forEach((name, k) => {
      const at = String(k + 1)
      const segment = chart.at(`Segment ${at}`)
      expect(centre(chart.at(`Value ${at}`))).toBeCloseTo(centre(segment))
      expect(middle(chart.at(`Value ${at}`))).toBeCloseTo(middle(segment))
      expect(chart.at(`Name ${at}`).x).toBeCloseTo(segment.x)
      expect(chart.at(`Name ${at}`).w).toBeCloseTo(segment.w)
      expect(chart.text(`Name ${at}`).chars).toBe(name)
    })
    expect(chart.text("Value 1").spans[0]).toMatchObject({ color: { var: "background" }, bold: true })
    expect(chart.text("Name 1").spans).toEqual([{ end: 8, bold: true }])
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
    expect(chart.has("Value 1")).toBe(false)
    expect(chart.text("Name 1").chars).toBe("2% Low")
    expect(chart.text("Name 2").chars).toBe("Medium")
    const scale = ["Strongly disagree", "Disagree", "Neither", "Agree", "Strongly agree"]
    const five = drawn("composition-bar", {
      parts: scale.map((name, k) => [name, [10, 15, 20, 35, 20][k]]),
      focus: "",
      order: "given",
      scale: "ordered",
    })
    expect([1, 2, 3, 4, 5].map((k) => five.text(`Name ${String(k)}`).chars)).toEqual(scale)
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
    expect([1, 2, 3, 4, 5].map((k) => chart.text(`Name ${String(k)}`).chars)).toEqual([
      "2% Strongly disagree",
      ...scale.slice(1),
    ])
    expect(chart.at("Key 2").x).toBeGreaterThan(chart.at("Key 1").x)
    expect(chart.opacity("Swatch 2")).toBe(chart.opacity("Segment 2"))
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
