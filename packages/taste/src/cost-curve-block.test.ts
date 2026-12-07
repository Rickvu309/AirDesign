import { describe, expect, it } from "vitest"

import { accent, bold, bottom, centre, drawn, right } from "./testing/drawn-chart.js"

const order = [
  "Pilbara majors",
  "Kestrel",
  "Carajás",
  "Pilbara juniors",
  "Southern Brazil",
  "Canada and Sweden",
  "West Africa",
  "China domestic",
]

describe("the cost-curve block", () => {
  it("sorts suppliers from cheapest to dearest, each bar as wide as its capacity, from one baseline", () => {
    const chart = drawn("cost-curve", {})
    const bars = order.map((name) => chart.at(`Bar: ${name}`))
    const base = chart.at("Baseline").y + chart.at("Baseline").h / 2
    bars.forEach((bar, at) => {
      expect(bottom(bar)).toBeCloseTo(base, 0)
      if (at > 0) {
        expect(bar.x).toBeGreaterThan(right(bars[at - 1]!))
        expect(bar.h).toBeGreaterThanOrEqual(bars[at - 1]!.h)
      }
    })
    const perUnit = chart.at("Bar: Pilbara majors").w / 300
    expect(chart.at("Bar: Kestrel").w / perUnit).toBeCloseTo(80, -1)
    expect(chart.at("Bar: China domestic").w / perUnit).toBeCloseTo(150, -1)
    expect(chart.problems()).toEqual([])
  })

  it("cuts the curve at demand and prices it at the bar the demand line crosses", () => {
    const chart = drawn("cost-curve", {})
    const demand = centre(chart.at("Demand"))
    const marginal = chart.at("Bar: China domestic")
    expect(demand).toBeGreaterThan(marginal.x)
    expect(demand).toBeLessThan(right(marginal))
    expect(Math.abs(chart.at("Clearing price").y - marginal.y)).toBeLessThanOrEqual(1)
    expect(chart.text("Clearing price label").chars).toBe("Clearing price $92/t")
    expect(chart.text("Demand label").chars).toBe("Demand 2027: 1,020 Mt")
  })

  it("paints the supplier in focus in the accent with its cost and a bold name, and the rest muted", () => {
    const chart = drawn("cost-curve", {})
    expect(chart.fill("Bar: Kestrel")).toEqual(accent)
    expect(chart.opacity("Bar: Carajás")).toBeLessThan(1)
    expect(chart.text("Cost: Kestrel").chars).toBe("$21/t")
    expect(bold(chart.text("Supplier: Kestrel"))).toBe(true)
    expect(bold(chart.text("Supplier: Carajás"))).toBe(false)
    expect(chart.has("Cost: Carajás")).toBe(false)
  })

  it("refuses demand beyond supply, a missing cost and a focus that names no supplier", () => {
    expect(() => drawn("cost-curve", { demand: 1200 })).toThrow(/cost-curve: give a demand .* at most the total/)
    expect(() =>
      drawn("cost-curve", {
        suppliers: [
          ["A", [10, 5]],
          ["B", [10]],
          ["C", [10, 7]],
        ],
        demand: 15,
        focus: "",
      }),
    ).toThrow(/cost-curve: give B a \[capacity, unit cost\] pair/)
    expect(() => drawn("cost-curve", { focus: "Rio" })).toThrow(/cost-curve: focus must be/)
  })
})
