import { type Text, type Theme, measureWith } from "@airdesign/doom"
import { expect, it } from "vitest"
import { fitMeasure, labelMeasure } from "./fit-measure.js"
import { letteringAdvance, letteringFace } from "./lettering-widths.js"
import { style } from "./styles.js"

const house = style("house")!.theme
const unknown: Theme = { ...house, fonts: { heading: "Grotesk Nobody Serves", body: "Grotesk Nobody Serves" } }
const estimate = measureWith({})
const text = (chars: string, extra: Partial<Text> = {}): Text => ({
  chars,
  spans: [],
  paras: [{}],
  style: "body",
  resize: "height",
  alignV: "top",
  ...extra,
})

it("measures House's words at IBM Plex Sans widths, not the estimate's", () => {
  const words = text("Wholesale, retail and direct channels")
  expect(fitMeasure(words, house, null).w).toBeCloseTo(528.7, 0)
  expect(estimate(words, house, null).w).toBeGreaterThan(fitMeasure(words, house, null).w * 1.1)
})

it("falls back to today's estimate for a font the served table does not hold", () => {
  for (const chars of ["Wholesale, retail and direct channels", "$18.4M", "AVERAGE TICKET SIZE"])
    for (const extra of [{}, { spans: [{ end: chars.length, bold: true }] }, { wrap: "words" as const }])
      expect(fitMeasure(text(chars, extra), unknown, 240)).toEqual(estimate(text(chars, extra), unknown, 240))
})

it("fits a House text with a character its fonts lack by the estimate, since a fallback font paints it", () => {
  for (const chars of ["✓ Included in every plan", "Launch 🚀 in Q3", "Привет, partners", "Ω ratio by region"])
    for (const extra of [{}, { wrap: "words" as const }])
      expect(fitMeasure(text(chars, extra), house, 240)).toEqual(estimate(text(chars, extra), house, 240))
})

it("measures Vietnamese horn letters at IBM Plex Sans widths", () => {
  const words = text("Tăng trưởng doanh thu của Hồ Chí Minh")
  expect(fitMeasure(words, house, null).w).toBeLessThan(estimate(words, house, null).w * 0.95)
})

it("lays out a House label with a digit at least as wide as it paints, whatever words it carries", () => {
  for (const chars of ["41%", "CAGR 12%", "FY2024E", "Above 50%", "NPS 72", "US$1.2bn", "Avg\n05–09"]) {
    const label = text(chars, { style: "caption" })
    expect(labelMeasure(label, house, null).w, chars).toBeGreaterThanOrEqual(fitMeasure(label, house, null).w)
  }
})

it("measures manga lettering at the widths the lettering is drawn with, marks and all", () => {
  for (const chars of ["NHIỆM VỤ KHẨN CẤP", "Rời khỏi khu rừng trước bình minh."])
    for (const bold of [false, true]) {
      const words = text(chars, { spans: [{ end: chars.length, font: letteringFace, bold, size: 28 }], wrap: "none" })
      const drawn = [...chars.normalize("NFC")].reduce((total, char) => total + letteringAdvance(char), 0) * 28
      expect(fitMeasure(words, house, null).w).toBeCloseTo(drawn, 0)
    }
})
