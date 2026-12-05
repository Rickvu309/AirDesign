import fc from "fast-check"
import { expect, it } from "vitest"

import { accent, bottom, centre, drawn } from "./testing/drawn-chart.js"

const names = ["Cloud", "Retail", "Online", "Services", "Support"] as const
const years = ["2021", "2022", "2023", "2024", "2025"] as const

const stacked = fc
  .record({
    parts: fc.uniqueArray(fc.constantFrom(...names), { minLength: 2, maxLength: 4 }),
    periods: fc.integer({ min: 2, max: 5 }).map((count) => years.slice(0, count)),
    focus: fc.nat(3),
  })
  .chain(({ parts, periods, focus }) =>
    fc
      .tuple(
        ...parts.map(() =>
          fc.array(fc.integer({ min: 5, max: 90 }), { minLength: periods.length, maxLength: periods.length }),
        ),
      )
      .map((values) => ({
        periods,
        parts: parts.map((name, at) => [name, values[at]!] as const),
        focus: parts[focus % parts.length]!,
      })),
  )

it("draws each part of a stacked column by its name: one stack order, the focus on the zero line in the accent, each value on its segment", () => {
  fc.assert(
    fc.property(stacked, ({ periods, parts, focus }) => {
      let chart: ReturnType<typeof drawn>
      try {
        chart = drawn("stacked-column", { periods, parts, focus })
      } catch (thrown) {
        if (thrown instanceof Error && "field" in thrown) return
        throw thrown
      }
      const zero = chart.at("Zero line")
      const upward = (period: string) =>
        parts
          .map(([name]) => name)
          .toSorted((a, b) => chart.at(`Segment: ${b} in ${period}`).y - chart.at(`Segment: ${a} in ${period}`).y)
      const order = upward(periods[0]!)
      expect(order[0]).toBe(focus)
      for (const period of periods) {
        expect(upward(period), period).toEqual(order)
        expect(bottom(chart.at(`Segment: ${focus} in ${period}`))).toBeCloseTo(zero.y)
        for (const [name, values] of parts) {
          const at = periods.indexOf(period)
          const segment = `Segment: ${name} in ${period}`
          expect(
            chart.fill(segment) === undefined
              ? undefined
              : JSON.stringify(chart.fill(segment)) === JSON.stringify(accent),
          ).toBe(name === focus)
          if (!chart.has(`Value: ${name} in ${period}`)) continue
          expect(chart.text(`Value: ${name} in ${period}`).chars).toBe(String(values[at]))
          expect(centre(chart.at(`Value: ${name} in ${period}`))).toBeCloseTo(centre(chart.at(segment)))
        }
      }
    }),
    { numRuns: 40 },
  )
})
