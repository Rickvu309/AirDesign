import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { notesOf } from "../../../tree/index.js"

const noted = (props: object) => {
  let chart: ReturnType<typeof drawn> | undefined
  const notes = notesOf(() => (chart = drawn("fan-chart", props)))
  return { notes, chart: chart! }
}

const fan = (levels: readonly number[], horizons = 6, periods = 10) => ({
  periods: Array.from({ length: periods }, (_, at) => `P${String(at)}`),
  history: [["Demand", Array.from({ length: periods }, (_, at) => 40.13 + ((at * 7.31) % 11))]],
  horizons: Array.from({ length: horizons }, (_, at) => `F${String(at)}`),
  projection: [["Median", Array.from({ length: horizons }, () => 45)]],
  bands: levels.map((level) => [
    String(level),
    Array.from({ length: horizons }, () => 45 - level / 9),
    Array.from({ length: horizons }, () => 45 + level / 9),
  ]),
})

describe("the fan chart", () => {
  it("notes an unusual count of horizons, periods or levels, and draws each", () => {
    expect(noted({}).notes).toEqual([])
    const cases = [
      [fan([30, 60, 90], 1), "horizons", "error bar"],
      [fan([30, 60, 90], 25), "horizons", "25 forecast horizons are more than the 24"],
      [fan([30, 60, 90], 48), "horizons", "48 forecast horizons"],
      [fan([30, 60, 90], 6, 41), "periods", "41 observed periods are more than the 40"],
      [fan([30, 60, 90], 6, 96), "periods", "96 observed periods"],
      [fan([90]), "bands", "1 prediction level is"],
      [fan([20, 40, 60, 75, 90]), "bands", "5 prediction levels are"],
    ] as const
    for (const [props, field, said] of cases) {
      const { notes, chart } = noted(props)
      expect(notes).toEqual([{ field, code: "block-count", note: expect.stringContaining(said) }])
      expect(chart.problems(), said).toEqual([])
    }
  })

  it("gives each of five levels its own shade", () => {
    const { chart } = noted(fan([20, 40, 60, 75, 90]))
    const shades = ["Band: 20%", ...[40, 60, 75, 90].map((level) => `Upper band: ${String(level)}%`)]
    expect(new Set(shades.map((name) => JSON.stringify(chart.fill(name)))).size).toBe(5)
  })

  it("notes a fan that stops short of 90%, and names the level it does reach", () => {
    const { notes, chart } = noted(fan([30, 80]))
    expect(notes).toEqual([{ field: "bands", code: "block-form", note: expect.stringContaining("covers 80%") }])
    expect(chart.text("Note").chars).toMatch(/outside\s+the\s+80%\s+prediction\s+band/u)
  })

  it("notes a gap nobody explains, and draws the gap", () => {
    const gap = { ...fan([30, 90], 6, 4), history: [["Demand", [40, null, 42, 43]]] }
    const { notes, chart } = noted(gap)
    expect(notes).toEqual([{ field: "note", code: "block-form", note: expect.stringContaining("Give the reason") }])
    expect(chart.path("Observed history").match(/M/gu)).toHaveLength(2)
    expect(chart.problems()).toEqual([])
    expect(noted({ ...gap, note: "P1: meter offline" }).notes).toEqual([])
  })

  it("refuses no bands, repeated levels, missing bounds and values that do not match the periods", () => {
    const good = fan([30, 90])
    expect(refusal("fan-chart", { ...good, bands: [] })).toMatchObject({ field: "bands" })
    expect(refusal("fan-chart", { ...good, bands: [good.bands[1], good.bands[1]] }).message).toMatch(/each level once/)
    expect(refusal("fan-chart", { ...good, bands: [["90", [1], [2]]] }).message).toMatch(/one pair of bounds/)
    expect(refusal("fan-chart", { ...good, history: [["Demand", [1, 2]]] })).toMatchObject({ field: "history" })
    expect(refusal("fan-chart", { ...good, projection: [["Median", [1]]] })).toMatchObject({ field: "projection" })
  })
})
