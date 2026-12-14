import { describe, expect, it } from "vitest"

import { style } from "../variables/index.js"
import { formats } from "../variables/index.js"
import { cards, parseCard } from "./cards.js"
import { layersOf } from "./layers.js"
import { measures } from "./measures/index.js"
import { itemsOf, spanOf } from "./measures/marks.js"
import { partMeasures } from "./measures/parts.js"
import { sampleOf } from "./samples.js"

const partSamples = {
  axis: "line",
  cell: "table",
  header: "list",
  label: "bar",
  legend: ["architecture", undefined, { notation: "classic" }],
  "list-item": "list",
  node: "flowchart",
  "source-line": "bar",
  tag: "kanban",
  "value-label": "column",
} satisfies Record<keyof typeof partMeasures, string | readonly [string, string | undefined, object?]>

describe("quality card measurements", () => {
  it("has an evaluator for every card measure, including parts", () => {
    const missing = [...cards()].flatMap(([name, card]) =>
      card.measures.filter(({ id }) => measures[name]?.[id] === undefined).map(({ id }) => `${name}/${id}`),
    )
    expect(missing).toEqual([])
  })

  it("rejects measure applicability that cannot select a sheet", () => {
    const pie = cards().get("pie")!
    const register = new Map(pie.rules.map(({ source }) => [source.id, { id: source.id, read: "full" }]))
    for (const applicability of [[], ["unknown"]]) {
      const measures = pie.measures.map((measure) => ({ ...measure, applicability }))
      expect(() => parseCard("pie", { ...pie, measures }, register)).toThrow(/measure applicability/)
    }
  })

  it.each(Object.entries(partSamples))("reads the %s measurements from the %s drawing", (part, sample) => {
    const format = formats[0]!
    const [block, variant, props] = typeof sample === "string" ? [sample] : sample
    const given = props === undefined ? undefined : { ...sampleOf(block, variant), ...props }
    const layers = layersOf(block, style("clinical")!.theme, format, variant, given)
    const card = cards().get(part)!
    for (const { id } of card.measures) {
      const values = measures[part]![id]!(layers, format.size)
      expect(values.length, id).toBeGreaterThan(0)
      expect(values.every(Number.isFinite), id).toBe(true)
    }
  })

  it.each(["grouped", "stacked"])("limits the width occupied by %s bars in the clinical wide sheet", (variant) => {
    const card = cards()
      .get("bar")!
      .measures.find(({ id }) => id === "bar-mark-width-share")!
    const layers = layersOf("bar", style("clinical")!.theme, formats[0]!, variant)
    const marks = itemsOf(layers, "Segment").map(({ box }) => box)
    expect(marks.length).toBeGreaterThan(0)
    const drawn = spanOf(marks, "x", "w")
    const labelled = spanOf([...marks, ...itemsOf(layers, "Name").map(({ box }) => box)], "x", "w")
    const widthShare = ((drawn.to - drawn.from) / (labelled.to - labelled.from)) * 100
    expect(widthShare).toBeGreaterThanOrEqual(card.min)
    expect(widthShare).toBeLessThanOrEqual(card.max)
  })
})
