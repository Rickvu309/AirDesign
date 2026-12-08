import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, style } from "../../../index.js"

const estimate = doom.measureWith({})

function drawn(props: object) {
  const { theme } = style("consulting")!
  const { size } = formats[0]!
  const grown = doom.doomFromTree({
    theme,
    size,
    slides: [{ children: [block("small-multiples", props, { theme, size })] }],
  })
  const fold = grown.doom
  const stored = (node: doom.Resolved) => fold.nodes.get(node.id as doom.NodeId)!
  const nameOf = (node: doom.Resolved) => doom.propOf(stored(node), "name") ?? ""
  type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
  const flat = (
    nodes: readonly doom.Resolved[],
    at: string,
    from: Box,
  ): { path: string; node: doom.Resolved; box: Box }[] =>
    nodes.flatMap((node) => {
      const path = at === "" ? nameOf(node) : `${at}/${nameOf(node)}`
      const box = { x: from.x + node.box.x, y: from.y + node.box.y, w: node.box.w, h: node.box.h }
      return [{ path, node, box }, ...flat(node.children, path, box)]
    })
  const layers = flat(doom.resolveSlide(fold, grown.slides[0]!, estimate), "", { x: 0, y: 0, w: 0, h: 0 })
  const find = (end: string) => layers.find(({ path }) => path.endsWith(end))
  return {
    has: (end: string) => find(end) !== undefined,
    box: (end: string) => find(end)!.box,
    all: (pattern: RegExp) => layers.filter(({ path }) => pattern.test(path)),
    words: (end: string) => doom.propOf(stored(find(end)!.node), "text")?.chars,
    path: (end: string) => {
      const geometry = doom.propOf(stored(find(end)!.node), "geometry")
      return geometry?.kind === "path" ? geometry.d : ""
    },
    problems: () => doom.layoutProblems(fold, grown.slides, estimate, problemRules),
  }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return (error as Error).message
  }
  throw new Error(`small-multiples drew ${JSON.stringify(props)}`)
}

const years = ["2022", "2023", "2024", "2025"]
const regions = [
  ["North", [10, 20, 30, 40]],
  ["South", [40, 30, 20, 10]],
  ["East", [20, 20, 20, 20]],
  ["West", [5, 10, 15, 20]],
  ["Wales", [30, 30, 35, 40]],
]

describe("the small multiples", () => {
  it("draws one panel per category, all the same size on one grid, each named by its category", () => {
    const chart = drawn({ periods: years, series: regions })
    const panels = chart.all(/\/Panel: [^/]+$/u).map(({ box }) => box)
    expect(panels).toHaveLength(5)
    for (const panel of panels) expect([panel.w, panel.h]).toEqual([panels[0]!.w, panels[0]!.h])
    expect(chart.words("Title: Wales/Name")).toBe("Wales")
    expect(chart.problems()).toEqual([])
  })

  it("puts every panel on one value scale, labelled once per row beside the first panel", () => {
    const chart = drawn({ periods: years, series: regions })
    const north = chart.box("Panel: North/Line: North")
    const south = chart.box("Panel: South/Line: South")
    expect(north.h).toBeCloseTo(south.h, 0)
    expect(chart.all(/\/Ticks: \d+$/u)).toHaveLength(2)
    expect(chart.box("Ticks: 1/Tick 1").x).toBeLessThan(chart.box("Panel: North").x)
    expect(chart.all(/Panel: [^/]+\/Tick/u)).toHaveLength(0)
  })

  it("shows the other categories in grey behind each panel's own line", () => {
    const chart = drawn({ periods: years, series: regions })
    expect(chart.all(/Panel: North\/Other: /u)).toHaveLength(4)
    expect(chart.has("Panel: North/Other: North")).toBe(false)
  })

  it("breaks a line at a missing value and says No data for a category with none", () => {
    const chart = drawn({
      periods: years,
      series: [...regions.slice(0, 3), ["West", [5, null, 15, 20]], ["Wales", [null, null, null, null]]],
    })
    expect(chart.path("Panel: West/Line: West").match(/M/gu)).toHaveLength(2)
    expect(chart.words("Panel: Wales/No data")).toBe("No data")
    expect(chart.problems()).toEqual([])
  })

  it("refuses too few or too many categories with what to use instead", () => {
    expect(refusal({ periods: years, series: regions.slice(0, 3) })).toMatch(/line block/u)
    const many = Array.from({ length: 13 }, (_, at) => [`Area ${String(at + 1)}`, [1, 2, 3, 4]])
    expect(refusal({ periods: years, series: many })).toMatch(/at most twelve panels/u)
  })
})
