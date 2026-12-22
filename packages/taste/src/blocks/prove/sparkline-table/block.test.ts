import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, style } from "../../../index.js"
import { notesOf } from "../../../tree/index.js"

const estimate = doom.measureWith({})
const months = ["Jul", "Aug", "Sep", "Oct"]

function drawn(props: object, look = "consulting") {
  const { theme } = style(look)!
  const { size } = formats[0]!
  const grown = doom.doomFromTree({
    theme,
    size,
    slides: [{ children: [block("sparkline-table", props, { theme, size })] }],
  })
  const fold = grown.doom
  const nameOf = (node: doom.Resolved) => doom.propOf(fold.nodes.get(node.id as doom.NodeId)!, "name") ?? ""
  const flat = (nodes: readonly doom.Resolved[], at: string): { path: string; node: doom.Resolved }[] =>
    nodes.flatMap((node) => {
      const path = at === "" ? nameOf(node) : `${at}/${nameOf(node)}`
      return [{ path, node }, ...flat(node.children, path)]
    })
  const layers = flat(doom.resolveSlide(fold, grown.slides[0]!, estimate), "")
  const find = (end: string) => layers.find(({ path }) => path.endsWith(end))
  return {
    has: (end: string) => find(end) !== undefined,
    words: (end: string) => doom.propOf(fold.nodes.get(find(end)!.node.id as doom.NodeId)!, "text")?.chars,
    box: (end: string) => find(end)!.node.box,
    all: (end: string) => layers.filter(({ path }) => path.endsWith(end)).map(({ node }) => node),
    rows: () =>
      layers.filter(({ path }) => /^Sparkline table\/Rows\/[^/]+$/u.test(path)).map(({ path }) => path.split("/")[2]!),
    problems: () => doom.layoutProblems(fold, grown.slides, estimate, problemRules),
  }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return (error as Error).message
  }
  throw new Error(`sparkline-table drew ${JSON.stringify(props)}`)
}

const three = [
  { name: "Orders shipped on time", unit: "%", target: 95, values: [93.5, 94.1, 95.6, 96.2] },
  { name: "Average days to deliver", unit: " days", target: 3, better: "down", values: [3.4, 3.3, 3.1, 3.2] },
  { name: "Parcels lost", values: [41, 37, 35, 30] },
]

describe("the sparkline table", () => {
  it("prints each measure's target, latest value and signed change on the period before", () => {
    const table = drawn({ periods: months, measures: three })
    expect(table.words("Latest: Header/Heading")).toBe("Oct")
    expect(table.words("Change: Header/Heading")).toBe("vs Sep")
    expect(table.words("Target: Orders shipped on time/Target")).toBe("≥ 95.0%")
    expect(table.words("Latest: Orders shipped on time/Value")).toBe("96.2%")
    expect(table.words("Change: Orders shipped on time/Change")).toBe("+0.6\u00a0pts")
    expect(table.words("Target: Average days to deliver/Target")).toBe("≤ 3.0\u00a0days")
    expect(table.words("Change: Average days to deliver/Change")).toBe("+0.1\u00a0days")
    expect(table.words("Target: Parcels lost/Target")).toBe("")
    expect(table.words("Change: Parcels lost/Change")).toBe("−5")
    expect(table.problems()).toEqual([])
  })

  it("marks only the measures that miss their target, beside the value, and explains the mark once", () => {
    const table = drawn({ periods: months, measures: three })
    expect(table.has("Latest: Average days to deliver/Status")).toBe(true)
    expect(table.has("Latest: Orders shipped on time/Status")).toBe(false)
    expect(table.has("Latest: Parcels lost/Status")).toBe(false)
    expect(table.words("Caution key: Misses its target")).toBe("Misses its target")
    const met = drawn({
      periods: months,
      measures: [three[0], { ...three[1], values: [3.4, 3.3, 3.1, 2.9] }, three[2]],
    })
    expect(met.has("Status")).toBe(false)
    expect(met.has("Key: misses")).toBe(false)
  })

  it("draws every trend line at one size in one column, over the periods the note names", () => {
    const table = drawn({ periods: months, measures: three })
    const lines = table.all("/Trend").filter((node) => node.children.length > 0)
    expect(lines).toHaveLength(3)
    for (const line of lines) {
      expect(line.box.w).toBe(lines[0]!.box.w)
      expect(line.box.h).toBe(lines[0]!.box.h)
    }
    const columns = three.map(({ name }) => table.box(`Trend: ${name}`).x)
    expect(new Set(columns).size).toBe(1)
    expect(table.words("Key/Note")).toBe("Trend lines run from Jul to Oct, each on its own scale.")
  })

  it("lines up every column across the header and the measure rows", () => {
    const table = drawn({})
    const keys = table.rows().filter((row) => !row.startsWith("Rule: ") && !row.startsWith("Group: "))
    for (const column of ["Measure", "Target", "Latest", "Change", "Trend"]) {
      const holders = keys.filter((row) => row.startsWith(`${column}: `)).map((row) => table.box(row))
      expect(holders.length).toBe(7)
      for (const holder of holders) expect([holder.x, holder.w]).toEqual([holders[0]!.x, holders[0]!.w])
    }
  })

  it("sets a heading row over each group, in the order the groups come", () => {
    const table = drawn({})
    expect(table.rows().filter((row) => row.startsWith("Group: "))).toEqual(["Group: Speed", "Group: Quality"])
    expect(
      refusal({
        measures: [
          { ...three[0], group: "A" },
          { ...three[1], group: "B" },
          { ...three[2], group: "A" },
        ],
        periods: months,
      }),
    ).toMatch(/keep the measures of group "A" together/u)
    expect(refusal({ measures: [{ ...three[0], group: "A" }, three[1], three[2]], periods: months })).toMatch(
      /give every measure a group, or none/u,
    )
  })

  it("prints No data for a missing latest value and No trend yet for fewer than three values", () => {
    const table = drawn({
      periods: months,
      measures: [...three.slice(0, 2), { name: "Parcels lost", values: [null, null, 35, null] }],
    })
    expect(table.words("Latest: Parcels lost/Value")).toBe("No data")
    expect(table.words("Change: Parcels lost/Change")).toBe("")
    expect(table.words("Trend: Parcels lost/Trend")).toBe("No trend yet")
    expect(table.problems()).toEqual([])
  })

  it("claims no trend in its footer when two periods draw none", () => {
    const short = {
      periods: months.slice(0, 2),
      measures: three.map((each) => ({ ...each, values: each.values.slice(0, 2) })),
    }
    expect(drawn(short).words("Note")).toMatch(/too few for a trend line/u)
  })

  it("notes one or two measures, ungrouped measures above a group and a long history, and draws them", () => {
    expect(notesOf(() => drawn({}))).toEqual([])
    const long = Array.from({ length: 100 }, (_, at) => `Week ${String(at + 1)}`)
    const cases = [
      [{ periods: months, measures: three.slice(0, 1) }, "measures", "block-count", "kpi-with-trend"],
      [{ periods: months, measures: three.slice(0, 2) }, "measures", "block-count", "kpi-with-trend"],
      [
        { periods: months, measures: [three[0], three[1], { ...three[2], group: "A" }] },
        "measures",
        "block-form",
        "2 of 3 measures sit above the first group",
      ],
      [
        { periods: months.slice(0, 2), measures: three.map((each) => ({ ...each, values: each.values.slice(0, 2) })) },
        "periods",
        "block-count",
        "2 periods are too few for a trend",
      ],
      [
        { periods: long, measures: three.map((each, k) => ({ ...each, values: long.map((_, at) => (at * k) % 13) })) },
        "periods",
        "block-count",
        "100 periods are more than the 48",
      ],
    ] as const
    for (const [props, field, code, said] of cases) {
      let table: ReturnType<typeof drawn> | undefined
      expect(notesOf(() => (table = drawn(props)))).toEqual([{ field, code, note: expect.stringContaining(said) }])
      expect(table!.problems(), said).toEqual([])
    }
  })

  const many = (count: number) =>
    Array.from({ length: count }, (_, at) => ({ name: `Measure ${String(at + 1)}`, values: [1, 2, 3, 4] }))

  it("refuses no measures, a table too tall for the slide, and values that miss a period, with what to do", () => {
    expect(refusal({ periods: months, measures: [] })).toMatch(/at least one measure/u)
    expect(refusal({ periods: months, measures: [{ ...three[0], values: [1, 2, 3] }, ...three.slice(1)] })).toMatch(
      /"Orders shipped on time" one value per period, 4 values/u,
    )
  })

  for (const count of [19, 36])
    it(`refuses no measures, a table too tall for the slide, and values that miss a period, with what to do: ${String(count)}`, () => {
      expect(
        notesOf(() => expect(refusal({ periods: months, measures: many(count) })).toMatch(/body holds 680 px/u)),
      ).toEqual([
        { field: "measures", code: "block-count", note: expect.stringContaining(`${String(count)} measures are more`) },
      ])
    })
})
