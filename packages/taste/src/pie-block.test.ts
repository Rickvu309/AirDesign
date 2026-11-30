import { describe, expect, it } from "vitest"

import { accent, bottom, centre, drawn, middle, right } from "./testing/drawn-chart.js"

const turn = Math.PI * 2
const parts = [
  ["Cloud", 54],
  ["Licences", 21],
  ["Services", 15],
  ["Support", 10],
] as const

describe("the pie block", () => {
  it("draws one ring of slices from 12 o'clock clockwise, largest first, the focus in the accent", () => {
    const chart = drawn("pie", {})
    const pie = chart.at("Pie")
    expect(pie.w).toBe(pie.h)
    const starts = [0, 0.54, 0.75, 0.9]
    starts.forEach((start, k) => {
      const [x, y] = chart
        .path(`Slice ${String(k + 1)}`)
        .slice(1)
        .split(" ")
        .map(Number)
      expect(x).toBeCloseTo(0.5 + 0.5 * Math.sin(start * turn))
      expect(y).toBeCloseTo(0.5 - 0.5 * Math.cos(start * turn))
    })
    expect(chart.fill("Slice 1")).toEqual(accent)
    expect([2, 3, 4].map((k) => chart.fill(`Slice ${String(k)}`))).toMatchObject([
      { opacity: 0.4 },
      { opacity: 0.3 },
      { opacity: 0.2 },
    ])
    expect(chart.problems()).toEqual([])
  })

  it("cuts the donut's hole at 0.42 of the ring and names the whole inside it", () => {
    const chart = drawn("pie", {})
    const radii = [...chart.path("Slice 2").matchAll(/A([0-9.]+) /g)].map(([, rx]) => Number(rx))
    expect(radii[1]! / radii[0]!).toBeCloseTo(0.42)
    expect(chart.text("Whole").chars).toBe("$240M\nrevenue")
    expect(centre(chart.at("Whole"))).toBeCloseTo(chart.at("Pie").w / 2)
    expect(drawn("pie", { variant: "pie" }).has("Whole")).toBe(false)
    expect([...drawn("pie", { variant: "pie" }).path("Slice 2").matchAll(/A/g)]).toHaveLength(1)
  })

  it("names and values each slice beside it, on the slice's side, joined by a leader to its middle", () => {
    const chart = drawn("pie", {})
    const pie = chart.at("Pie")
    parts.forEach(([name, value], k) => {
      const at = String(k + 1)
      const text = chart.text(`Name ${at}`)
      expect(text.chars).toBe(`${String(value)}% ${name}`)
      const side = chart.at(k === 0 ? "Right names" : "Left names")
      expect(side.x >= right(pie) || right(side) <= pie.x).toBe(true)
      const anchor = chart.at(`Anchor ${at}`)
      expect(chart.node(`Leader ${at}`)).toBeDefined()
      expect(Math.abs(middle(chart.at(`Name ${at}`)) - anchor.y)).toBeLessThan(pie.h / 4)
    })
    expect(chart.text("Name 1").spans).toEqual([{ end: 9, bold: true }])
    expect(chart.text("Name 2").spans).toEqual([{ end: 3, bold: true }, { end: 12 }])
  })

  it("keeps a given natural order, puts Other last when ranked and spreads labels that would touch", () => {
    const given = drawn("pie", {
      parts: [
        ["Low", 20],
        ["Medium", 50],
        ["High", 30],
      ],
      focus: "Medium",
      order: "given",
    })
    expect([1, 2, 3].map((k) => given.text(`Name ${String(k)}`).chars)).toEqual(["20% Low", "50% Medium", "30% High"])
    const ranked = drawn("pie", {
      parts: [
        ["Other", 4],
        ["Retail", 60],
        ["Online", 30],
        ["Phone", 6],
      ],
      focus: "Retail",
    })
    expect([1, 2, 3, 4].map((k) => ranked.text(`Name ${String(k)}`).chars)).toEqual([
      "60% Retail",
      "30% Online",
      "6% Phone",
      "4% Other",
    ])
    expect(bottom(ranked.at("Name 4"))).toBeLessThanOrEqual(ranked.at("Name 3").y)
    expect(ranked.problems()).toEqual([])
  })

  it("notes shares that add up to 99% or 101% because of rounding", () => {
    const chart = drawn("pie", {
      parts: [
        ["Cloud", 54],
        ["Licences", 21],
        ["Services", 15],
        ["Support", 9],
      ],
    })
    expect(chart.text("Note").chars).toBe("Shares add up to 99% because of\u00a0rounding.")
    expect(drawn("pie", {}).has("Note")).toBe(false)
  })

  it("refuses one part, six parts, shares that are not one whole, a missing share and similar parts", () => {
    expect(() => drawn("pie", { parts: [["All", 100]], focus: "" })).toThrow(/pie: give 2 to 5 parts; one part/)
    const six = ["A", "B", "C", "D", "E", "F"].map((name, k) => [name, k === 0 ? 50 : 10])
    expect(() => drawn("pie", { parts: six, focus: "" })).toThrow(/pie: give 2 to 5 parts; combine the smallest/)
    expect(() =>
      drawn("pie", {
        parts: [
          ["Cloud", 54],
          ["Licences", 21],
        ],
      }),
    ).toThrow(/pie: the shares add up to 75%, not 100%/)
    expect(() =>
      drawn("pie", {
        parts: [
          ["Cloud", 54],
          ["Licences", null],
        ],
      }),
    ).toThrow(/name an unknown share "Not stated"/)
    expect(() =>
      drawn("pie", {
        parts: [
          ["North", 34],
          ["South", 33],
          ["West", 33],
        ],
        focus: "",
      }),
    ).toThrow(/pie: the parts are of similar size; compare them in a bar block/)
    expect(() => drawn("pie", { focus: "Hardware" })).toThrow(/pie: focus must be "" or one of/)
  })
})
