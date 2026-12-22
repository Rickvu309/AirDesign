import { describe, expect, it } from "vitest"

import { accent, bottom, centre, drawn, middle, right } from "../../../testing/drawn-chart.js"
import { notesOf } from "../../../tree/index.js"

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
      expect(mark.h).toBeLessThanOrEqual(bar.h * 1.5 + 0.01)
      expect(mark.w).toBeLessThan(bar.h / 4)
      expect(middle(chart.at(`Name: ${region}`))).toBeCloseTo(middle(bar))
      expect(right(chart.at(`Name: ${region}`))).toBeCloseTo(right(zero))
    })
    expect(chart.problems()).toEqual([])
  })

  it("keeps the same short target stroke when the chart has only three rows", () => {
    const chart = drawn("target-against-actual", {
      rows: [
        ["North", 48, 45],
        ["South", 31, 40],
        ["East", 39, 38],
      ],
    })
    expect(chart.at("Target: North").h).toBeCloseTo(chart.at("Bar: North").h * 1.25)
  })

  it("sorts the items by their gap to target, so the misses gather at the bottom, or keeps the given order", () => {
    const chart = drawn("target-against-actual", {})
    expect(downward(chart, regions)).toEqual(["North", "West", "East", "Central", "Coast", "South"])
    const given = drawn("target-against-actual", { order: "given" })
    expect(downward(given, regions)).toEqual(["South", "North", "Central", "East", "West", "Coast"])
  })

  it("labels short and long actual bars beside their ends", () => {
    const chart = drawn("target-against-actual", {})
    regions.forEach((region, i) => {
      const value = chart.at(`Value: ${region}`)
      expect(chart.text(`Value: ${region}`).chars).toBe(String(actuals[i]))
      expect(middle(value)).toBeCloseTo(middle(chart.at(`Bar: ${region}`)))
      expect(value.x).toBeGreaterThanOrEqual(right(chart.at(`Bar: ${region}`)) - 0.01)
    })
    expect(chart.at("Value: North").x).toBeCloseTo(right(chart.at("Bar: North")))
    expect(chart.at("Value: South").x).toBeCloseTo(right(chart.at("Bar: South")))
    expect(chart.problems()).toEqual([])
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

  it("names the first bar and its target directly", () => {
    const chart = drawn("target-against-actual", { actual: "FY26", target: "Plan" })
    expect(chart.text("Series: FY26").chars).toBe("FY26")
    expect(chart.text("Series: Plan").chars).toBe("Plan")
    expect(centre(chart.at("Series: Plan"))).toBeCloseTo(centre(chart.at("Target: North")))
    expect(middle(chart.at("Series: FY26"))).toBeCloseTo(middle(chart.at("Bar: North")))
    expect(bottom(chart.at("Series: Plan"))).toBeLessThanOrEqual(chart.at("Target: North").y)
    expect(chart.has("Key")).toBe(false)
  })

  it("gives every target its value above its mark when the rows leave room, and names the bars only through their values", () => {
    const chart = drawn("target-against-actual", {
      rows: [
        ["Women", 54.5, 50],
        ["First Nations staff", 3.6, 2.6],
        ["First language other than English", 3.8, 19],
      ],
      target: "Benchmark",
      focus: "First language other than English",
    })
    expect(chart.text("Series: Benchmark").chars).toBe("Benchmark 50.0")
    expect(chart.text("Target value: First Nations staff").chars).toBe("2.6")
    expect(chart.text("Target value: First language other than English").chars).toBe("19.0")
    expect(chart.has("Series: Actual")).toBe(false)
    for (const [label, mark] of [
      ["Series: Benchmark", "Target: Women"],
      ["Target value: First language other than English", "Target: First language other than English"],
    ] as const) {
      expect(centre(chart.at(label))).toBeCloseTo(centre(chart.at(mark)))
      expect(bottom(chart.at(label))).toBeLessThanOrEqual(chart.at(mark).y)
    }
  })

  it("names a shared target and its value above the line", () => {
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
    expect(chart.at("Target line").h).toBeCloseTo(chart.at("Zero line").h)
    expect(chart.text("Series: Target").chars).toBe("Target (92%)")
    expect(chart.problems()).toEqual([])
  })

  it("paints the item the title is about in the accent and the rest muted, or every bar in the accent", () => {
    const chart = drawn("target-against-actual", {})
    expect(chart.fill("Bar: South")).toEqual(accent)
    expect(chart.fill("Bar: North")).toEqual(muted)
    const all = drawn("target-against-actual", { focus: "" })
    for (const region of regions) expect(all.fill(`Bar: ${region}`)).toEqual(accent)
  })

  it("notes one item and draws it, and notes more than twenty-five before the names collide", () => {
    expect(notesOf(() => drawn("target-against-actual", {}))).toEqual([])
    let one: ReturnType<typeof drawn> | undefined
    expect(notesOf(() => (one = drawn("target-against-actual", { rows: [["North", 48, 45]], focus: "" })))).toEqual([
      { field: "rows", code: "block-count", note: expect.stringMatching(/has 1.*KPI block.*progress bar/) },
    ])
    expect(one!.problems()).toEqual([])
  })

  for (const count of [26, 50])
    it(`notes one item and draws it, and notes more than twenty-five before the names collide: ${String(count)}`, () => {
      const rows = Array.from({ length: count }, (_, i) => [`Store ${String(i + 1)}`, 10 + i, 20])
      expect(
        notesOf(() => expect(() => drawn("target-against-actual", { rows, focus: "" })).toThrow(/px wide .* overlaps/)),
      ).toEqual([
        { field: "rows", code: "block-count", note: expect.stringMatching(/^\d+ items are more than the 25.*groups/) },
      ])
    })

  it("refuses a negative value and rows with no target at all", () => {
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
