import { describe, expect, it } from "vitest"

import { accent, bottom, centre, drawn, middle, right } from "./testing/drawn-chart.js"

describe("the stacked column block", () => {
  const parts = [
    ["Cloud", [12, 21, 33, 46, 60]],
    ["Licences", [41, 39, 36, 32, 29]],
    ["Services", [18, 19, 20, 21, 22]],
    ["Support", [9, 10, 10, 11, 11]],
  ] as const

  it("stacks each part on the one below in proportion, the focus on the zero line in the accent", () => {
    const chart = drawn("stacked-column", {})
    const zero = chart.at("Zero line")
    const scale = chart.at("Segment 5.1").h / 60
    parts.forEach(([, values], k) =>
      values.forEach((value, i) => {
        const segment = chart.at(`Segment ${String(i + 1)}.${String(k + 1)}`)
        expect(segment.h).toBeCloseTo(value * scale)
        expect(segment.w).toBeCloseTo(chart.at("Segment 1.1").w)
        if (k === 0) expect(bottom(segment)).toBeCloseTo(zero.y)
        else expect(bottom(segment)).toBeCloseTo(chart.at(`Segment ${String(i + 1)}.${String(k)}`).y)
      }),
    )
    expect(chart.fill("Segment 1.1")).toEqual(accent)
    expect(chart.opacity("Segment 1.1")).toBeUndefined()
    expect([2, 3, 4].map((k) => chart.opacity(`Segment 1.${String(k)}`))).toEqual([0.4, 0.3, 0.2])
    expect(chart.node("Segment 1.2")!.stroke).toMatchObject({ sides: { b: 2 } })
    expect(chart.node("Segment 1.1")!.stroke).toBeUndefined()
    expect(chart.problems()).toEqual([])
  })

  it("puts the focus first and Other last whatever order the parts come in", () => {
    const chart = drawn("stacked-column", {
      periods: ["2025", "2026"],
      parts: [
        ["Other", [5, 6]],
        ["Retail", [40, 42]],
        ["Online", [20, 30]],
      ],
      focus: "Online",
    })
    expect([1, 2, 3].map((k) => chart.text(`Part ${String(k)}`).chars)).toEqual(["Online", "Retail", "Other"])
  })

  it("prints each segment's value inside it, each total above its stack and names the parts beside the latest stack", () => {
    const chart = drawn("stacked-column", {})
    expect(centre(chart.at("Value 3.2"))).toBeCloseTo(centre(chart.at("Segment 3.2")))
    expect(middle(chart.at("Value 3.2"))).toBeCloseTo(middle(chart.at("Segment 3.2")))
    expect(chart.text("Value 3.2").chars).toBe("36")
    expect(chart.text("Value 3.1").spans[0]).toMatchObject({ color: { var: "background" } })
    expect(chart.text("Total 5").chars).toBe("122")
    expect(bottom(chart.at("Total 5"))).toBeCloseTo(chart.at("Segment 5.4").y)
    expect(chart.at("Total 5").y).toBeCloseTo(0)
    parts.forEach((_, k) => {
      const part = chart.at(`Part ${String(k + 1)}`)
      expect(middle(part)).toBeCloseTo(middle(chart.at(`Segment 5.${String(k + 1)}`)))
      expect(part.x).toBeGreaterThan(right(chart.at("Segment 5.1")))
    })
    expect(chart.text("Part 1").spans).toEqual([{ end: 5, bold: true }])
  })

  it("refuses one part, six parts, a negative or missing value and a focus that is not a part", () => {
    expect(() => drawn("stacked-column", { parts: [["Cloud", [1, 2, 3, 4, 5]]] })).toThrow(
      /stacked-column: parts must be a list of 2 to 5/,
    )
    const six = ["A", "B", "C", "D", "E", "F"].map((name) => [name, [1, 1, 1, 1, 1]])
    expect(() => drawn("stacked-column", { parts: six, focus: "A" })).toThrow(
      /stacked-column: parts must be a list of 2 to 5/,
    )
    for (const value of [-1, null])
      expect(() =>
        drawn("stacked-column", {
          parts: [
            ["Cloud", [value, 1, 1, 1, 1]],
            ["Other", [1, 1, 1, 1, 1]],
          ],
        }),
      ).toThrow(/stacked-column: give each part one value of zero or more per period, 5 values/)
    expect(() => drawn("stacked-column", { focus: "" })).toThrow(/stacked-column: focus must be one of "Cloud"/)
  })
})

describe("a stack's thin segments", () => {
  it("leaves a segment's value out when the segment is under 7% of the tallest stack, keeping the total", () => {
    const chart = drawn("stacked-column", {
      periods: ["2024", "2025", "2026"],
      parts: [
        ["Cloud", [4, 30, 60]],
        ["Licences", [80, 70, 60]],
      ],
      focus: "Cloud",
    })
    expect(chart.has("Value 1.1")).toBe(false)
    expect(chart.has("Segment 1.1")).toBe(true)
    expect(chart.text("Total 1").chars).toBe("84")
    expect(chart.text("Value 2.1").chars).toBe("30")
    expect(chart.problems()).toEqual([])
  })
})
