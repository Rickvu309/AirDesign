import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, style } from "../../../index.js"
import { notesOf } from "../../../tree/index.js"

const estimate = doom.measureWith({})

function drawn(props: object) {
  const { theme } = style("consulting")!
  const { size } = formats[0]!
  const grown = doom.doomFromTree({
    theme,
    size,
    slides: [{ children: [block("bump-chart", props, { theme, size })] }],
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
    words: (end: string) => doom.propOf(stored(find(end)!.node), "text")?.chars,
    stroke: (end: string) => doom.propOf(stored(find(end)!.node), "strokes")?.[0],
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
  throw new Error(`bump-chart drew ${JSON.stringify(props)}`)
}

const middle = ({ y, h }: { y: number; h: number }) => y + h / 2
const centre = ({ x, w }: { x: number; w: number }) => x + w / 2
const quarters = ["Q1", "Q2", "Q3", "Q4"]
const regions = [
  ["North", [1, 2, 2, 3]],
  ["South", [2, 1, 1, 1]],
  ["East", [3, 3, 3, 2]],
]

describe("the bump chart", () => {
  it("puts rank 1 on the top row and every rank on an evenly spaced row, named at both ends", () => {
    const chart = drawn({ periods: quarters, rows: regions, focus: [] })
    const firstRow = middle(chart.box("Point: North Q1"))
    expect(middle(chart.box("Point: South Q1"))).toBeGreaterThan(firstRow)
    expect(middle(chart.box("Point: South Q4"))).toBeCloseTo(firstRow, 0)
    const pitch = middle(chart.box("Point: South Q1")) - firstRow
    expect(middle(chart.box("Point: East Q1")) - middle(chart.box("Point: South Q1"))).toBeCloseTo(pitch, 0)
    expect(middle(chart.box("Start name: North"))).toBeCloseTo(firstRow, 0)
    expect(middle(chart.box("End name: South"))).toBeCloseTo(firstRow, 0)
    expect(chart.words("End rank: North/Rank")).toBe("3")
    expect(centre(chart.box("Period: Q1"))).toBeCloseTo(centre(chart.box("Point: North Q1")), 0)
    expect(chart.problems()).toEqual([])
  })

  it("keeps the lines between the names, clear of every word", () => {
    const chart = drawn({ periods: quarters, rows: regions, focus: [] })
    const line = chart.box("Line: North")
    const start = chart.box("Start rank: North")
    const end = chart.box("End rank: North")
    expect(line.x).toBeGreaterThanOrEqual(start.x + start.w)
    expect(line.x + line.w).toBeLessThanOrEqual(end.x)
  })

  it("writes a shared rank with = on neighbouring rows and greys the items outside focus", () => {
    const chart = drawn({
      periods: quarters,
      rows: [...regions, ["West", [3, 4, 4, 4]]],
      focus: ["South"],
    })
    expect(chart.words("Start rank: East/Rank")).toBe("=3")
    expect(chart.words("Start rank: West/Rank")).toBe("=3")
    expect(middle(chart.box("Point: West Q1"))).toBeGreaterThan(middle(chart.box("Point: East Q1")))
    expect(chart.stroke("Line: South")).not.toEqual(chart.stroke("Line: North"))
    expect(chart.stroke("Line: North")).toEqual(chart.stroke("Line: East"))
  })

  it("sets an item ranked outside the list below it, with its outside rank written", () => {
    const chart = drawn({ periods: quarters, rows: [...regions.slice(0, 2), ["East", [12, 3, 3, 3]]], focus: [] })
    expect(chart.words("Start rank: East/Rank")).toBe("12")
    expect(middle(chart.box("Point: East Q1"))).toBeGreaterThan(middle(chart.box("Point: South Q1")))
  })

  it("breaks a line where an item was not ranked and draws no point there", () => {
    const chart = drawn({ periods: quarters, rows: [...regions.slice(0, 2), ["East", [3, 3, null, 3]]], focus: [] })
    expect(chart.has("Point: East Q3")).toBe(false)
    expect(chart.path("Line: East").match(/M/gu)).toHaveLength(2)
    expect(chart.problems()).toEqual([])
  })

  it("refuses what a bump chart cannot show, with the block to use", () => {
    expect(
      refusal({ periods: ["2024"], rows: regions.map(([name, ranks]) => [name, (ranks as number[]).slice(0, 1)]) }),
    ).toMatch(/at least two periods/u)
    expect(refusal({ periods: quarters, rows: regions.slice(0, 1), focus: [] })).toMatch(/at least two items/u)
    expect(refusal({ periods: quarters, rows: [...regions.slice(0, 2), ["East", [3, 2.5, 3, 2]]], focus: [] })).toMatch(
      /line block/u,
    )
    expect(refusal({ periods: quarters, rows: regions, focus: ["West"] })).toMatch(/not an item/u)
  })

  const noted = (props: object) => {
    let chart: ReturnType<typeof drawn> | undefined
    const notes = notesOf(() => (chart = drawn(props)))
    expect(chart!.problems()).toEqual([])
    return notes
  }
  const count = (field: string, words: string) => [{ field, code: "block-count", note: expect.stringContaining(words) }]
  const turning = (items: number, periods: number) => ({
    periods: Array.from({ length: periods }, (_, at) => String(1990 + at)),
    rows: Array.from({ length: items }, (_, k) => [
      `Item ${String(k + 1)}`,
      Array.from({ length: periods }, (_, at) => ((k + Math.floor(at / 4)) % items) + 1),
    ]),
    focus: ["Item 1"],
  })

  it("draws the default with no note", () => {
    expect(noted({})).toEqual([])
  })

  for (const [items, periods, field, words] of [
    [2, 5, "rows", "2 items are fewer than the 3"],
    [5, 2, "periods", "2 periods are fewer than the 3"],
    [5, 13, "periods", "13 periods are more than the 12"],
    [5, 24, "periods", "24 periods are more than the 12"],
  ] as const)
    it(`notes and draws: ${words}`, () => {
      expect(noted(turning(items, periods))).toEqual(count(field, words))
    })

  it("names fewer periods when they crowd, always the first and the last", () => {
    const long = drawn(turning(5, 24))
    expect([long.has("Period: 1990"), long.has("Period: 1991"), long.has("Period: 2013")]).toEqual([true, false, true])
  })

  it("notes more than four coloured items and draws them", () => {
    expect(noted({ ...turning(6, 5), focus: ["Item 1", "Item 2", "Item 3", "Item 4", "Item 5"] })).toEqual(
      count("focus", "5 coloured items are more than the 4"),
    )
  })

  it("refuses twenty-one items by height", () => {
    expect(refusal(turning(21, 5))).toMatch(/px of height/u)
  })
})
