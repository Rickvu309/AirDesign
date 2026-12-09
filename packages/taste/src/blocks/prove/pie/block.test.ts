import { describe, expect, it } from "vitest"

import { accent, bottom, centre, drawn, middle, right } from "../../../testing/drawn-chart.js"

const turn = Math.PI * 2
const parts = [
  ["Cloud", 54],
  ["Licences", 21],
  ["Services", 15],
  ["Support", 10],
] as const

const startOf = (chart: ReturnType<typeof drawn>, name: string) => {
  const [x, y] = chart.path(`Slice: ${name}`).slice(1).split(" ").map(Number)
  return (Math.atan2(x! - 0.5, 0.5 - y!) + turn) % turn
}

const clockwise = (chart: ReturnType<typeof drawn>, names: readonly string[]) =>
  names.toSorted((a, b) => startOf(chart, a) - startOf(chart, b))

describe("the pie block", () => {
  it("draws one ring of slices from 12 o'clock clockwise, largest first, the focus in the accent", () => {
    const chart = drawn("pie", {})
    const pie = chart.at("Pie")
    expect(pie.w).toBe(pie.h)
    const starts = [0, 0.54, 0.75, 0.9]
    starts.forEach((start, k) => {
      const [x, y] = chart.path(`Slice: ${parts[k]![0]}`).slice(1).split(" ").map(Number)
      expect(x).toBeCloseTo(0.5 + 0.5 * Math.sin(start * turn))
      expect(y).toBeCloseTo(0.5 - 0.5 * Math.cos(start * turn))
    })
    expect(chart.fill("Slice: Cloud")).toEqual(accent)
    expect(["Licences", "Services", "Support"].map((name) => chart.fill(`Slice: ${name}`))).toMatchObject([
      { opacity: 0.4 },
      { opacity: 0.3 },
      { opacity: 0.2 },
    ])
    expect(chart.problems()).toEqual([])
  })

  it("leaves room for the whole inside the donut's hole", () => {
    const chart = drawn("pie", { whole: "**$240M**\nrevenue" })
    const radii = [...chart.path("Slice: Licences").matchAll(/A([0-9.]+) /g)].map(([, rx]) => Number(rx))
    expect(radii[1]! / radii[0]!).toBeCloseTo(0.45)
    expect(chart.text("Whole").chars).toBe("$240M\nrevenue")
    expect(centre(chart.at("Whole"))).toBeCloseTo(chart.at("Pie").w / 2)
    expect(drawn("pie", { variant: "pie" }).has("Whole")).toBe(false)
    expect(drawn("pie", {}).has("Whole")).toBe(false)
    expect([...drawn("pie", { variant: "pie" }).path("Slice: Licences").matchAll(/A/g)]).toHaveLength(1)
  })

  it("names and values each slice beside it, on the slice's side, joined by a leader to its middle", () => {
    const chart = drawn("pie", {})
    const pie = chart.at("Pie")
    parts.forEach(([name, value], k) => {
      const text = chart.text(`Name: ${name}`)
      expect(text.chars).toBe(`${String(value)}% ${name}`)
      const side = chart.at(k === 0 ? "Right names" : "Left names")
      expect(side.x >= right(pie) || right(side) <= pie.x).toBe(true)
      const anchor = chart.at(`Anchor: ${name}`)
      expect(chart.node(`Leader: ${name}`)).toBeDefined()
      expect(Math.abs(middle(chart.at(`Name: ${name}`)) - anchor.y)).toBeLessThan(pie.h / 4)
    })
    expect(chart.text("Name: Cloud").spans).toEqual([{ end: 9, bold: true }])
    expect(chart.text("Name: Licences").spans).toEqual([{ end: 3, bold: true }, { end: 12 }])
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
    expect(clockwise(given, ["High", "Low", "Medium"])).toEqual(["Low", "Medium", "High"])
    expect(["Low", "Medium", "High"].map((name) => given.text(`Name: ${name}`).chars)).toEqual([
      "20% Low",
      "50% Medium",
      "30% High",
    ])
    const ranked = drawn("pie", {
      parts: [
        ["Other", 4],
        ["Retail", 60],
        ["Online", 30],
        ["Phone", 6],
      ],
      focus: "Retail",
    })
    const order = clockwise(ranked, ["Other", "Retail", "Online", "Phone"])
    expect(order.map((name) => ranked.text(`Name: ${name}`).chars)).toEqual([
      "60% Retail",
      "30% Online",
      "6% Phone",
      "4% Other",
    ])
    expect(bottom(ranked.at("Name: Other"))).toBeLessThanOrEqual(ranked.at("Name: Phone").y)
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

  it("lights the largest part when the agent names no focus", () => {
    const chart = drawn("pie", {
      parts: [
        ["Retail", 30],
        ["Online", 45],
        ["Wholesale", 25],
      ],
    })
    expect(chart.text("Name: Online").spans.every((span) => span.bold === true)).toBe(true)
    expect(chart.text("Name: Retail").spans.at(-1)!.bold).toBeUndefined()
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
