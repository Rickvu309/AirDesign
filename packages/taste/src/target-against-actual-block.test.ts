import { describe, expect, it } from "vitest"

import { accent, bottom, centre, drawn, middle, right } from "./testing/drawn-chart.js"

const regions = ["North", "West", "East", "Central", "Coast", "South"]
const actuals = [48, 44, 39, 35, 28, 31]
const targets = [45, 42, 38, 36, 32, 40]
const muted = { kind: "solid", color: { var: "text" } }

const downward = (chart: ReturnType<typeof drawn>, names: readonly string[]) =>
  names.toSorted((a, b) => middle(chart.at(`Name: ${a}`)) - middle(chart.at(`Name: ${b}`)))

describe("the target against actual block", () => {
  it("grows each actual bar from zero and crosses it with a short mark at its own target", () => {
    const chart = drawn("target-against-actual", {})
    const zero = chart.at("Zero line")
    const unit = chart.at("Bar: North").w / 48
    regions.forEach((region, i) => {
      const bar = chart.at(`Bar: ${region}`)
      const mark = chart.at(`Target: ${region}`)
      expect(bar.x).toBeCloseTo(right(zero))
      expect(bar.w).toBeCloseTo(actuals[i]! * unit)
      expect(centre(mark) - bar.x).toBeCloseTo(targets[i]! * unit)
      expect(middle(mark)).toBeCloseTo(middle(bar))
      expect(mark.h).toBeGreaterThan(bar.h)
      expect(mark.w).toBeLessThan(bar.h / 4)
      expect(middle(chart.at(`Name: ${region}`))).toBeCloseTo(middle(bar))
      expect(right(chart.at(`Name: ${region}`))).toBeCloseTo(right(zero))
    })
    expect(chart.problems()).toEqual([])
  })

  it("sorts the items by their gap to target, so the misses gather at the bottom, or keeps the given order", () => {
    const chart = drawn("target-against-actual", {})
    expect(downward(chart, regions)).toEqual(["North", "West", "East", "Central", "Coast", "South"])
    const given = drawn("target-against-actual", { order: "given" })
    expect(downward(given, regions)).toEqual(["South", "North", "Central", "East", "West", "Coast"])
  })

  it("prints every actual in one column after the bars", () => {
    const chart = drawn("target-against-actual", {})
    const column = chart.at("Value: North").x
    regions.forEach((region, i) => {
      const value = chart.at(`Value: ${region}`)
      expect(chart.text(`Value: ${region}`).chars).toBe(String(actuals[i]))
      expect(value.x).toBeCloseTo(column)
      expect(middle(value)).toBeCloseTo(middle(chart.at(`Bar: ${region}`)))
      expect(value.x).toBeGreaterThanOrEqual(right(chart.at(`Bar: ${region}`)) - 0.01)
      expect(value.x).toBeGreaterThanOrEqual(right(chart.at(`Target: ${region}`)) - 0.01)
    })
  })

  it("draws the mark alone with n/a for a missing actual, and the bar alone with no target for a missing target", () => {
    const chart = drawn("target-against-actual", {
      rows: [
        ["North", 48, 45],
        ["South", null, 40],
        ["East", 39, null],
      ],
    })
    expect(chart.has("Bar: South")).toBe(false)
    expect(chart.has("Target: South")).toBe(true)
    expect(chart.text("Value: South").chars).toBe("n/a")
    expect(chart.has("Target: East")).toBe(false)
    expect(chart.text("Value: East").chars).toBe("39, no target")
    expect(chart.problems()).toEqual([])
  })

  it("names the bars and the marks in a key above the chart", () => {
    const chart = drawn("target-against-actual", { actual: "FY26", target: "Plan" })
    expect(chart.text("Key: FY26").chars).toBe("FY26")
    expect(chart.text("Key: Plan").chars).toBe("Plan")
    expect(chart.has("Key: FY26 swatch")).toBe(true)
    expect(chart.has("Key: Plan swatch")).toBe(true)
    expect(bottom(chart.at("Key"))).toBeLessThanOrEqual(chart.plot().y)
  })

  it("draws one target shared by every item as one line across the chart, named with its value in the key", () => {
    const chart = drawn("target-against-actual", {
      rows: [
        ["Cardiology", 94, 92],
        ["Orthopaedics", 81, 92],
        ["Dermatology", 97, 92],
      ],
      suffix: "%",
      focus: "",
    })
    expect(chart.has("Target: Cardiology")).toBe(false)
    const line = chart.at("Target line")
    expect(line.h).toBeCloseTo(chart.plot().h)
    expect(chart.text("Key: Target").chars).toBe("Target (92%)")
    expect(chart.problems()).toEqual([])
  })

  it("paints the item the title is about in the accent and the rest and the key muted, or every bar in the accent", () => {
    const chart = drawn("target-against-actual", {})
    expect(chart.fill("Bar: South")).toEqual(accent)
    expect(chart.fill("Bar: North")).toEqual(muted)
    expect(chart.fill("Key: Actual swatch")).toEqual(muted)
    const all = drawn("target-against-actual", { focus: "" })
    for (const region of regions) expect(all.fill(`Bar: ${region}`)).toEqual(accent)
    expect(all.fill("Key: Actual swatch")).toEqual(accent)
  })

  it("refuses one item, more than twenty-five, a negative value and rows with no target at all", () => {
    expect(() => drawn("target-against-actual", { rows: [["North", 48, 45]], focus: "" })).toThrow(
      /target against actual: one value against one target.*KPI block.*progress bar/,
    )
    const many = Array.from({ length: 26 }, (_, i) => [`Store ${String(i + 1)}`, 10 + i, 20])
    expect(() => drawn("target-against-actual", { rows: many, focus: "" })).toThrow(
      /target against actual: you gave 26 items.*at most 25.*groups/,
    )
    expect(() =>
      drawn("target-against-actual", {
        rows: [
          ["North", -4, 45],
          ["South", 31, 40],
        ],
        focus: "",
      }),
    ).toThrow(/target against actual: "North".*below zero.*variance chart/)
    expect(() =>
      drawn("target-against-actual", {
        rows: [
          ["North", 48, null],
          ["South", 31, null],
        ],
        focus: "",
      }),
    ).toThrow(/target against actual: give a target.*bar block/)
  })
})
