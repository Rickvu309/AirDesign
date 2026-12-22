import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, fitMeasure, formats, style } from "../../../index.js"
import { fixedFacts, notesOf } from "../../../tree/index.js"

import { accent, bottom, centre, drawn, middle, right } from "../../../testing/drawn-chart.js"

describe("the stacked column block", () => {
  const parts = [
    ["Cloud", [12, 21, 33, 46, 60]],
    ["Licences", [41, 39, 36, 32, 29]],
    ["Services", [18, 19, 20, 21, 22]],
    ["Support", [9, 10, 10, 11, 11]],
  ] as const
  const years = ["2022", "2023", "2024", "2025", "2026E"]

  it("stacks each part on the one below in proportion, the focus on the zero line in the accent", () => {
    const chart = drawn("stacked-column", {})
    const zero = chart.at("Zero line")
    const scale = chart.at("Segment: Cloud in 2026E").h / 60
    parts.forEach(([, values], k) =>
      values.forEach((value, i) => {
        const segment = chart.at(`Segment: ${parts[k]![0]} in ${years[i]!}`)
        expect(segment.h).toBeCloseTo(value * scale)
        expect(segment.w).toBeCloseTo(chart.at("Segment: Cloud in 2022").w)
        if (k === 0) expect(bottom(segment)).toBeCloseTo(zero.y)
        else expect(bottom(segment)).toBeCloseTo(chart.at(`Segment: ${parts[k - 1]![0]} in ${years[i]!}`).y)
      }),
    )
    expect(chart.fill("Segment: Cloud in 2022")).toEqual(accent)
    expect(chart.opacity("Segment: Cloud in 2022")).toBeUndefined()
    expect([2, 3, 4].map((k) => chart.opacity(`Segment: ${parts[k - 1]![0]} in 2022`))).toEqual([0.4, 0.3, 0.2])
    expect(chart.node("Segment: Licences in 2022")!.stroke).toMatchObject({ sides: { b: 2 } })
    expect(chart.node("Segment: Cloud in 2022")!.stroke).toBeUndefined()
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
    const upward = ["Other", "Retail", "Online"].toSorted(
      (a, b) => middle(chart.at(`Part: ${b}`)) - middle(chart.at(`Part: ${a}`)),
    )
    expect(upward).toEqual(["Online", "Retail", "Other"])
    expect(bottom(chart.at("Segment: Online in 2025"))).toBeCloseTo(chart.at("Zero line").y)
  })

  it("prints each segment's value inside it, each total above its stack and names the parts beside the latest stack", () => {
    const chart = drawn("stacked-column", {})
    expect(centre(chart.at("Value: Licences in 2024"))).toBeCloseTo(centre(chart.at("Segment: Licences in 2024")))
    expect(middle(chart.at("Value: Licences in 2024"))).toBeCloseTo(middle(chart.at("Segment: Licences in 2024")))
    expect(chart.text("Value: Licences in 2024").chars).toBe("36")
    expect(chart.text("Value: Cloud in 2024").spans[0]).toMatchObject({ color: { var: "background" } })
    expect(chart.text("Total: 2026E").chars).toBe("122")
    expect(bottom(chart.at("Total: 2026E"))).toBeCloseTo(chart.at("Segment: Support in 2026E").y)
    expect(chart.at("Total: 2026E").y).toBeCloseTo(0)
    parts.forEach(([name]) => {
      const part = chart.at(`Part: ${name}`)
      expect(middle(part)).toBeCloseTo(middle(chart.at(`Segment: ${name} in 2026E`)))
      expect(part.x).toBeGreaterThan(right(chart.at("Segment: Cloud in 2026E")))
    })
    expect(chart.text("Part: Cloud").spans).toEqual([{ end: 5, bold: true }])
  })

  it("normalises different totals to a common height and directly names the parts beside the last stack", () => {
    const chart = drawn("stacked-column", {
      variant: "100%",
      periods: ["2025", "2026"],
      parts: [
        ["Cloud", [15, 40]],
        ["Services", [10, 60]],
      ],
    })
    const top = chart.at("Segment: Services in 2025").y
    const bottom = chart.at("Zero line").y
    expect(chart.at("Segment: Services in 2026").y).toBeCloseTo(top)
    expect(chart.at("Segment: Cloud in 2025").h / (bottom - top)).toBeCloseTo(0.6)
    expect(chart.text("Value: Cloud in 2025").chars).toBe("60%")
    expect(chart.text("Value: Cloud in 2026").chars).toBe("40")
    expect(chart.has("Total: 2025")).toBe(false)
    expect(chart.has("Note")).toBe(false)
    expect(chart.has("Key")).toBe(false)
    expect(middle(chart.at("Part: Services"))).toBeCloseTo(middle(chart.at("Segment: Services in 2026")))
    expect(middle(chart.at("Part: Cloud"))).toBeCloseTo(middle(chart.at("Segment: Cloud in 2026")))
  })

  it("uses consistent precision for comparable segments and keeps totals concise", () => {
    const chart = drawn("stacked-column", {
      periods: ["2025", "2026"],
      parts: [
        ["Cloud", [1.173, 1.336]],
        ["Retail", [0.878, 0.972]],
      ],
    })
    expect(chart.text("Value: Cloud in 2025").chars).toBe("1.17")
    expect(chart.text("Value: Retail in 2025").chars).toBe("0.88")
    expect(chart.text("Total: 2026").chars).toBe("2.31")
  })

  it("prints totals in the segments' own unit and precision, never abbreviating plain numbers", () => {
    const periods = ["2022", "2023", "2024", "2025", "2026"]
    const chart = drawn("stacked-column", {
      subtitle: "Revenue by segment, VND billion",
      periods,
      parts: [
        ["Retail", [520, 600, 680, 750, 830]],
        ["Wholesale", [330, 380, 420, 470, 520]],
      ],
      focus: "Retail",
    })
    expect(chart.text("Value: Retail in 2022").chars).toBe("520")
    const totals = periods.flatMap((period) =>
      chart.has(`Total: ${period}`) ? [chart.text(`Total: ${period}`).chars] : [],
    )
    expect(totals).toEqual(
      ["850", "980", "1,100", "1,220", "1,350"].filter((_, at) => chart.has(`Total: ${periods[at]!}`)),
    )
    expect(totals.join(" ")).not.toMatch(/K/)
    const millions = drawn("stacked-column", {
      periods: ["2025", "2026"],
      parts: [
        ["Cloud", [1_100_000, 1_220_000]],
        ["Retail", [900_000, 1_000_000]],
      ],
    })
    expect(["2025", "2026"].map((period) => millions.text(`Total: ${period}`).chars)).toEqual(["2.00M", "2.22M"])
  })

  it("prints each total as the sum of its printed segments, in their unit and decimals", () => {
    const cases = [
      {
        parts: [
          ["Cloud", [600_000, 500_000]],
          ["Retail", [450_000, 400_000]],
        ],
        totals: ["1,050K", "900K"],
      },
      {
        parts: [
          ["Cloud", [6_300, 6_000]],
          ["Retail", [2_600, 2_500]],
          ["Other", [2_080, 2_000]],
        ],
        totals: ["10.98K", "10.50K"],
      },
      {
        parts: [
          ["Cloud", [630, 600]],
          ["Retail", [260, 250]],
          ["Other", [208, 200]],
        ],
        totals: ["1,098", "1,050"],
      },
    ]
    for (const { parts, totals } of cases) {
      const chart = drawn("stacked-column", { periods: ["2025", "2026"], parts, focus: "Cloud" })
      expect(["2025", "2026"].map((period) => chart.text(`Total: ${period}`).chars)).toEqual(totals)
    }
  })

  it("notes one part or more than five, draws them, and never shades two neighbours alike", () => {
    expect(notesOf(() => drawn("stacked-column", {}))).toEqual([])
  })

  for (const variant of ["absolute", "100%"])
    it(`notes one part or more than five, draws them, and never shades two neighbours alike: ${String(variant)}`, () => {
      for (const count of [1, 6, 12]) {
        const parts = Array.from({ length: count }, (_, k) => [
          `Part ${String(k + 1)}`,
          years.map((_, i) => 10 + ((k * 3 + i) % 7)),
        ])
        let chart: ReturnType<typeof drawn> | undefined
        expect(notesOf(() => (chart = drawn("stacked-column", { parts, variant })))).toEqual([
          {
            field: "parts",
            code: "block-count",
            note: expect.stringMatching(
              count === 1 ? /this one has 1.*column block/ : /^\d+ parts are more than the 5.*Other/,
            ),
          },
        ])
        expect(chart!.problems(), `${variant} ${String(count)}`).toEqual([])
        const looks = parts.map(([name]) => {
          const segment = `Segment: ${String(name)} in 2022`
          return JSON.stringify([chart!.fill(segment), chart!.opacity(segment)])
        })
        expect(looks.slice(1).every((look, k) => look !== looks[k])).toBe(true)
        for (const [name] of parts) expect(chart!.has(`Part: ${String(name)}`)).toBe(true)
      }
    })

  it("notes one column or more than twenty, draws them, and thins the names that would touch", () => {})

  for (const count of [1, 21, 40])
    it(`notes one column or more than twenty, draws them, and thins the names that would touch: ${String(count)}`, () => {
      const periods = Array.from({ length: count }, (_, i) => String(2000 + i))
      const parts = ["A", "B"].map((name, k) => [name, periods.map((_, i) => 10 + ((k * 3 + i) % 7))])
      let chart: ReturnType<typeof drawn> | undefined
      expect(notesOf(() => (chart = drawn("stacked-column", { periods, parts })))).toEqual([
        {
          field: "periods",
          code: "block-count",
          note: expect.stringMatching(count === 1 ? /composition-bar/ : /^\d+ columns are more than the 20/),
        },
      ])
      expect(chart!.problems(), String(count)).toEqual([])
      expect(chart!.has(`Name: ${periods.at(-1)!}`)).toBe(true)
      expect(periods.every((period) => chart!.has(`Name: ${period}`))).toBe(count === 1)
      expect(periods.every((period) => chart!.has(`Segment: A in ${period}`))).toBe(true)
    })

  it("refuses a negative or missing value and a focus that is not a part", () => {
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

  it("lights the first part when the agent names no focus", () => {
    const chart = drawn("stacked-column", {
      periods: ["2025", "2026"],
      parts: [
        ["Retail", [10, 12]],
        ["Cloud", [5, 9]],
      ],
    })
    expect(chart.fill("Segment: Retail in 2025")).toEqual({ kind: "solid", color: { var: "accent1" } })
    expect(chart.text("Part: Retail").spans).toEqual([{ end: 6, bold: true }])
  })

  it("says shares are rounded only when a stack's printed shares do not add up to 100", () => {
    const thirds = drawn("stacked-column", {
      variant: "100%",
      periods: ["2025", "2026"],
      parts: [
        ["A", [1, 1]],
        ["B", [1, 1]],
        ["C", [1, 2]],
      ],
    })
    expect(thirds.text("Note").chars).toMatch(/^Shares are rounded to the nearest percentage/)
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
    expect(chart.has("Value: Cloud in 2024")).toBe(false)
    expect(chart.has("Segment: Cloud in 2024")).toBe(true)
    expect(chart.text("Total: 2024").chars).toBe("84")
    expect(chart.text("Value: Cloud in 2025").chars).toBe("30")
    expect(chart.problems()).toEqual([])
  })

  it("joins the parts whose sum the title claims in one hue on the zero line and prints the sum beside the first column", () => {
    const chart = drawn("stacked-column", {
      variant: "100%",
      periods: ["All", "Europe", "Asia"],
      parts: [
        ["Opportunistic", [2, 0, 2]],
        ["Risk", [8, 9, 9]],
        ["Differentiator", [19, 22, 17]],
        ["Strategic", [61, 63, 61]],
        ["Existential", [10, 5, 11]],
      ],
      focus: ["Existential", "Strategic", "All"],
    })
    const zero = chart.at("Zero line").y
    expect(bottom(chart.at("Segment: Existential in All"))).toBeCloseTo(zero)
    expect(bottom(chart.at("Segment: Strategic in All"))).toBeCloseTo(chart.at("Segment: Existential in All").y)
    expect(chart.fill("Segment: Existential in All")).toEqual({ kind: "solid", color: { var: "accent1" } })
    expect(chart.fill("Segment: Strategic in All")).toMatchObject({ kind: "solid", color: { var: "accent1" } })
    expect(chart.fill("Segment: Strategic in All")).not.toEqual(chart.fill("Segment: Existential in All"))
    expect(chart.opacity("Segment: Existential in All")).toBeUndefined()
    expect(chart.fill("Segment: Risk in All")).toEqual({ kind: "solid", color: { var: "text" } })
    expect(chart.text("Claim").chars).toBe("71%")
    expect(chart.text("Claim").spans[0]!.color).toEqual({ var: "accent1" })
    const claim = chart.at("Claim")
    const bracket = chart.at("Claim bracket")
    expect(chart.path("Claim bracket")).toBe("M1 0 L0 0 L0 1 L1 1")
    expect(bracket.y).toBeCloseTo(chart.at("Segment: Strategic in All").y)
    expect(bottom(bracket)).toBeCloseTo(zero)
    expect(right(bracket)).toBeLessThanOrEqual(chart.at("Segment: Existential in All").x)
    expect(right(claim)).toBeLessThan(bracket.x)
    expect(middle(claim)).toBeCloseTo(middle(bracket))
    expect(chart.problems()).toEqual([])
    expect(drawn("stacked-column", {}).has("Claim")).toBe(false)
    expect(() => drawn("stacked-column", { focus: ["Cloud", "Nowhere"] })).toThrow(
      /stacked-column: focus must be one of "Cloud"/,
    )
  })

  it("prints the claimed sum for the first period by default, for the last when focus names it, and leaves out a middle one with a note", () => {
    const survey = {
      variant: "100%",
      periods: ["All", "Europe", "Asia"],
      parts: [
        ["Opportunistic", [2, 0, 2]],
        ["Risk", [8, 9, 9]],
        ["Differentiator", [19, 22, 17]],
        ["Strategic", [61, 63, 61]],
        ["Existential", [10, 5, 11]],
      ],
    }
    const first = drawn("stacked-column", { ...survey, focus: ["Existential", "Strategic"] })
    expect(first.text("Claim").chars).toBe("71%")
    expect(right(first.at("Claim bracket"))).toBeLessThanOrEqual(first.at("Segment: Existential in All").x)
    const chart = drawn("stacked-column", { ...survey, focus: ["Existential", "Strategic", "Asia"] })
    expect(chart.text("Claim").chars).toBe("72%")
    const bracket = chart.at("Claim bracket")
    const column = chart.at("Segment: Existential in Asia")
    expect(chart.path("Claim bracket")).toBe("M0 0 L1 0 L1 1 L0 1")
    expect(bracket.x).toBeGreaterThanOrEqual(right(column))
    expect(bracket.y).toBeCloseTo(chart.at("Segment: Strategic in Asia").y)
    expect(chart.at("Claim").x).toBeGreaterThan(right(bracket))
    expect(chart.problems()).toEqual([])
    let middleOne: ReturnType<typeof drawn> | undefined
    expect(
      notesOf(
        () => (middleOne = drawn("stacked-column", { ...survey, focus: ["Existential", "Strategic", "Europe"] })),
      ),
    ).toEqual([
      { field: "focus", code: "block-form", note: expect.stringMatching(/"Europe" is left out.*first or the last/) },
    ])
    expect(middleOne!.has("Claim")).toBe(false)
    expect(middleOne!.has("Claim bracket")).toBe(false)
    expect(middleOne!.problems()).toEqual([])
    expect(() => drawn("stacked-column", { ...survey, focus: ["Existential", "Strategic", "All", "Asia"] })).toThrow(
      /focus names one period/,
    )
  })

  it("draws a crowded chart with fewer labels instead of refusing it: totals at the ends, no values inside", () => {
    const periods = Array.from({ length: 15 }, (_, i) => String(2010 + i))
    const chart = drawn("stacked-column", {
      periods,
      parts: [
        ["Cloud", periods.map((_, i) => 3000 + i * 7)],
        ["Licences", periods.map((_, i) => 2000 + i)],
        ["Services", periods.map(() => 1000)],
      ],
    })
    expect(chart.problems()).toEqual([])
    expect(chart.has("Total: 2010")).toBe(true)
    expect(chart.has("Total: 2024")).toBe(true)
    expect(chart.has("Total: 2017")).toBe(false)
    expect(chart.has("Value: Cloud in 2010")).toBe(false)
    expect(drawn("stacked-column", {}).has("Value: Cloud in 2024")).toBe(true)
  })
})

describe("values inside a narrow column in House", () => {
  it("lays each value out by the served widths, so its ink keeps a gap to the column's edges", () => {
    const { theme } = style("house")!
    const { size } = formats[0]!
    const props = {
      title: "Direct lending's share of middle-market buyout loans rose from 36% in 2014 to 90% in 2024",
      subtitle: "Share of US middle-market leveraged buyout loan issuance, by debt type, %, 2014 to 2024",
      variant: "100%",
      suffix: "%",
      focus: "Direct lending",
      source: "a loan market data provider",
      periods: ["2014", "2015", "2016", "2017", "2018", "2019", "2020", "2021", "2022", "2023", "2024"],
      parts: [
        ["Direct lending", [36, 51, 56, 49, 63, 58, 66, 75, 80, 80, 90]],
        ["Syndicated debt", [64, 49, 44, 51, 37, 42, 34, 25, 20, 20, 10]],
      ],
    }
    const room = { w: 1096, h: 680 }
    const tree = block("stacked-column", props, { theme, size, room })
    const box = { ...(tree.props as doom.Props).box, ...room }
    const grown = doom.doomFromTree({
      theme,
      size,
      slides: [{ children: [{ ...tree, props: { ...tree.props, box } }] }],
    })
    const [drawn] = doom.resolveSlide(grown.doom, grown.slides[0]!, fitMeasure)
    const boxes = new Map<string, { x: number; w: number; ink?: number }>()
    const visit = (node: doom.Resolved, x: number) => {
      for (const kid of node.children) {
        const name = String(doom.propOf(grown.doom.nodes.get(doom.readNodeId(kid.id)!), "name") ?? "")
        const line = kid.text?.lines[0]
        boxes.set(name, {
          x: x + kid.box.x + (line?.x ?? 0),
          w: kid.box.w,
          ...(line === undefined ? {} : { ink: line.ink }),
        })
        visit(kid, x + kid.box.x)
      }
    }
    visit(drawn!, 0)
    const values = [...boxes.keys()].filter((name) => name.startsWith("Value: "))
    expect(values).toHaveLength(22)
    for (const name of values) {
      const value = boxes.get(name)!
      const segment = boxes.get(name.replace("Value: ", "Segment: "))!
      expect(value.x - segment.x, name).toBeGreaterThanOrEqual(fixedFacts.labelTouch)
      expect(segment.x + segment.w - (value.x + value.ink!), name).toBeGreaterThanOrEqual(fixedFacts.labelTouch)
    }
  })
})
