import { propOf } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { layersOf, placed, rebuilt, rootOf, textOf, textsOf, typedOver, typedWords } from "./testing/hand-edits.js"
import { sampleOf } from "./testing/samples.js"

const calendar = "calendar-heat-map"
const sample = sampleOf(calendar)
const { years } = sample
if (!Array.isArray(years)) throw new Error("The calendar sample needs both years")
const laterYear = years.slice(1)

describe(`${calendar} keeps a hand edit with its year`, () => {
  it("when the first year is inserted", () => {
    const before = placed(calendar, { ...sample, years: laterYear })
    const { w, h } = propOf(rootOf(before), "box")!
    const fresh = typedOver(placed(calendar, sample, { w, h }), "2025", "Last year")
    const after = rebuilt(typedOver(before, "2025", "Last year"), sample)
    expect(textsOf(after)).toEqual(textsOf(fresh))
  })

  it.each([
    { change: "the first year is deleted", next: laterYear, labels: [typedWords] },
    { change: "the years are reversed", next: years.toReversed(), labels: ["2024", typedWords] },
  ])("when $change", ({ next, labels }) => {
    const before = placed(calendar, sample)
    const after = rebuilt(typedOver(before, "2025", typedWords), { ...sample, years: next })
    const yearLabels = layersOf(after)
      .filter((node) => propOf(node, "name")?.startsWith("Year label: "))
      .map(textOf)
    expect(yearLabels).toEqual(labels)
  })
})
