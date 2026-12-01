import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, styles, variablesOf } from "./index.js"

const estimate = doom.measureWith({})

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Drawn = { readonly name: string; readonly box: Box; readonly node: doom.Node }

const paintOf = (node: doom.Node) => {
  const bound = doom.propOf(node, "bound") ?? {}
  return bound["fills.0.color"] ?? bound["strokes.0.color"]
}

function drawn(props: object, style = "consulting", format = formats[0]!) {
  const { theme } = styles.find(({ id }) => id === style)!
  const { size } = format
  const room = { w: Number(variablesOf(theme, size)["layout.region.body.w"]) }
  const tree = block("waffle", props, { theme, size, room })
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  const layers: Drawn[] = []
  const walk = (nodes: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of nodes) {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      layers.push({
        name: doom.propOf(grown.doom.nodes.get(node.id as doom.NodeId)!, "name") ?? "",
        box,
        node: grown.doom.nodes.get(node.id as doom.NodeId)!,
      })
      walk(node.children, box)
    }
  }
  const [root] = doom.resolveSlide(grown.doom, grown.slides[0]!, estimate)
  walk([root!], { x: 0, y: 0 })
  const one = (name: string) => {
    const found = layers.filter((layer) => layer.name === name)
    expect(
      found.map(({ name: each }) => each),
      name,
    ).toEqual([name])
    return found[0]!
  }
  const cellsOf = (waffle: string) => Array.from({ length: 100 }, (_, at) => one(`Cell: ${waffle} ${String(at + 1)}`))
  return {
    root: root!.box,
    least: (tree.props as doom.Props).sizing.minW!,
    at: (name: string) => one(name).box,
    has: (name: string) => layers.some((layer) => layer.name === name),
    text: (name: string) => doom.propOf(one(name).node, "text")!.chars.replace(/\u00a0/gu, " "),
    spans: (name: string) => doom.propOf(one(name).node, "text")!.spans,
    cellsOf,
    steps: (waffle: string) => cellsOf(waffle).map(({ node }) => paintOf(node)),
    fills: (waffle: string) => cellsOf(waffle).map(({ node }) => doom.propOf(node, "fills")?.[0]),
    swatch: (key: string) => paintOf(one(`Swatch: ${key}`).node),
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const step = (n: number) => `part.heat-cell.sequential.${String(n)}`
const empty = "part.heat-cell.empty"
const run = (counts: readonly (readonly [number, number])[]) =>
  counts.flatMap(([n, count]) => Array(count).fill(n === 0 ? empty : step(n)))
const right = (box: Box) => box.x + box.w
const areas = [
  ["Cities", [72]],
  ["Towns", [58]],
  ["Villages", [31]],
  ["Farms", [12]],
]

const payments = {
  title: "",
  subtitle: "How shoppers paid, by store type, 2026, % of transactions",
  categories: ["Card", "Phone", "Cash"],
  rest: "",
  focus: "",
  waffles: [
    ["Supermarkets", [58, 27, 15]],
    ["Corner shops", [41, 18, 41]],
  ],
}

describe("the waffle block", () => {
  it("fills a ten by ten grid of equal cells from the top left, row by row, one cell for each point", () => {
    const chart = drawn({})
    for (const [waffle, share] of [
      ["Cities", 72],
      ["Towns", 58],
      ["Rural areas", 31],
    ] as const) {
      const cells = chart.cellsOf(waffle)
      const first = cells[0]!.box
      cells.forEach(({ box }, at) => {
        expect(box.w).toBe(first.w)
        expect(box.h).toBe(first.h)
        expect(box.y).toBeCloseTo(first.y + Math.floor(at / 10) * (cells[10]!.box.y - first.y))
        expect(box.x).toBeCloseTo(first.x + (at % 10) * (cells[1]!.box.x - first.x))
      })
      expect(chart.steps(waffle)).toEqual(
        run([
          [4, share],
          [0, 100 - share],
        ]),
      )
      expect(chart.text(`Share: ${waffle}`)).toBe(`${String(share)}%`)
      expect(chart.text(`Name: ${waffle}`)).toBe(waffle)
      expect(chart.at(`Share: ${waffle}`).y).toBeGreaterThan(cells[99]!.box.y + cells[99]!.box.h)
      expect(chart.at(`Share: ${waffle}`).x).toBeCloseTo(first.x)
    }
    expect(chart.at("Cell: Towns 1").y).toBe(chart.at("Cell: Cities 1").y)
    expect(chart.text("Category: Full fibre")).toBe("Full fibre")
    expect(chart.text("Category: No full fibre")).toBe("No full fibre")
    expect(chart.swatch("Full fibre")).toBe("part.segment.sequential.4")
    expect(chart.swatch("No full fibre")).toBe(empty)
    expect(chart.text("Name: Rural areas")).toBe("Rural areas")
    expect(chart.spans("Name: Rural areas")).toEqual([{ end: 11, bold: true }])
    expect(chart.spans("Share: Rural areas")[0]).toMatchObject({ color: { var: "accent1" } })
    expect(chart.spans("Share: Towns")[0]?.color).toBeUndefined()
    expect(chart.problems()).toEqual([])
    expect(() => drawn({ focus: "Villages" })).toThrow(
      /waffle: focus must be "" or one of "Cities", "Towns", "Rural areas"/,
    )
  })

  it("keeps the gap between cells a small share of the cell and the cells square for one to four waffles", () => {
    for (const format of formats)
      for (const count of [1, 3, 4]) {
        const chart = drawn({ waffles: areas.slice(0, count), focus: "" }, "consulting", format)
        const [a, b] = chart.cellsOf("Cities")
        const gap = (b!.box.x - right(a!.box)) / a!.box.w
        expect(gap, `${format.name} ${String(count)}`).toBeGreaterThanOrEqual(0.03)
        expect(gap, `${format.name} ${String(count)}`).toBeLessThanOrEqual(0.09)
        expect(a!.box.w / a!.box.h).toBe(1)
      }
  })

  it.each(styles.map(({ id }) => id))("draws four waffles in %s on the 4:3 body with no problems", (id) => {
    expect(drawn({ waffles: areas, focus: "" }, id, formats[1]!).problems()).toEqual([])
  })

  it("runs each category as one block in the same order and colour in every waffle, with one key and every share written", () => {
    const chart = drawn(payments)
    expect(chart.steps("Supermarkets")).toEqual(
      run([
        [5, 58],
        [4, 27],
        [3, 15],
      ]),
    )
    expect(chart.steps("Corner shops")).toEqual(
      run([
        [5, 41],
        [4, 18],
        [3, 41],
      ]),
    )
    expect(chart.text("Share: Supermarkets")).toBe("58%")
    expect(chart.text("Others: Supermarkets")).toBe("27% Phone, 15% Cash")
    expect(chart.has("Category: Card")).toBe(true)
    const two = drawn({
      ...payments,
      categories: ["Card", "Phone"],
      rest: "Other",
      waffles: [["Supermarkets", [58, 27]]],
    })
    expect(two.steps("Supermarkets")).toEqual(
      run([
        [5, 58],
        [3, 27],
        [0, 15],
      ]),
    )
    expect(two.swatch("Other")).toBe(empty)
    expect(two.problems()).toEqual([])
  })

  it("draws four waffles on smaller cells so they fit the 4:3 body", () => {
    const four = { waffles: areas, focus: "" }
    const three = drawn({})
    const chart = drawn(four, "consulting", formats[1]!)
    expect(chart.at("Cell: Cities 1").w).toBeLessThan(three.at("Cell: Cities 1").w)
    expect(right(chart.at("Cell: Farms 100"))).toBeLessThanOrEqual(right(chart.root))
    expect(chart.problems()).toEqual([])
  })

  it("rounds shares to whole points and says so, and draws an empty outlined grid with No data for a missing share", () => {
    const rounded = drawn({
      waffles: [
        ["Cities", [71.6]],
        ["Towns", [58.2]],
        ["Rural areas", [30.9]],
      ],
    })
    expect(rounded.text("Share: Cities")).toBe("72%")
    expect(rounded.steps("Rural areas")).toEqual(
      run([
        [4, 31],
        [0, 69],
      ]),
    )
    expect(rounded.text("Note")).toBe("Shares are rounded to whole points.")
    const both = drawn({
      waffles: [
        ["Cities", [71.6]],
        ["Towns", [null]],
        ["Rural areas", [30.9]],
      ],
      note: "Towns: survey not run in 2026",
    })
    expect(both.text("Note")).toBe("Towns: survey not run in 2026. Shares are rounded to whole points.")
    const missing = drawn({
      waffles: [
        ["Cities", [72]],
        ["Towns", [null]],
        ["Rural areas", [31]],
      ],
      note: "Towns: survey not run in 2026",
    })
    expect(missing.text("Share: Towns")).toBe("No data")
    expect(
      missing
        .fills("Towns")
        .every((fill) => JSON.stringify(fill) === JSON.stringify({ kind: "solid", color: { var: "background" } })),
    ).toBe(true)
    expect(doom.propOf(missing.cellsOf("Towns")[0]!.node, "text")).toBeUndefined()
    expect(missing.problems()).toEqual([])
    expect(() =>
      drawn({
        waffles: [
          ["Cities", [72]],
          ["Towns", [null]],
        ],
      }),
    ).toThrow(/waffle: say in note why a waffle has no data/)
  })

  it("refuses a share above 100, a fraction of a point, a count, too many categories and too many waffles, with advice", () => {
    expect(() => drawn({ waffles: [["Cities", [120]]] })).toThrow(
      /waffle: "Cities" adds up to 120%.*KPI or a bar.*pictogram/,
    )
    expect(() => drawn({ ...payments, waffles: [["Supermarkets", [58, 47, 15]]] })).toThrow(/adds up to 120%/)
    expect(() => drawn({ waffles: [["Cities", [0.4]]] })).toThrow(
      /waffle: "Cities" gives 0.4%, less than one cell.*KPI or a bar/,
    )
    expect(() =>
      drawn({
        ...payments,
        categories: ["Card", "Phone", "Cash", "Voucher"],
        rest: "Other",
        waffles: [["Supermarkets", [50, 20, 10, 10]]],
      }),
    ).toThrow(/waffle: draw at most 4 colours counting the empty cells.*Other/)
    expect(() => drawn({ waffles: Array.from({ length: 5 }, (_, at) => [`Area ${String(at + 1)}`, [10]]) })).toThrow(
      /waffle: set at most 4 waffles side by side.*bar/,
    )
    expect(() => drawn({ ...payments, waffles: [["Supermarkets", [58, 27]]] })).toThrow(
      /waffle: give "Supermarkets" one share per category, 3 shares/,
    )
    expect(() => drawn({ waffles: [["Cities", [-5]]] })).toThrow(/waffle: give shares from 0 to 100/)
  })

  it("draws the largest cells that fit the room, spreads the waffles edge to edge, and declares each form's narrowest box", () => {
    const halfBody = 624
    const between = 48
    const sized = (count: number, format = formats[0]!, extra: object = {}) =>
      drawn({ waffles: areas.slice(0, count), focus: "", ...extra }, "consulting", format)
    const cell = (chart: ReturnType<typeof drawn>) => chart.at("Cell: Cities 1").w
    expect(cell(sized(3))).toBe(36)
    expect(cell(sized(3, formats[1]!))).toBe(36)
    expect(cell(sized(4))).toBe(24)
    expect(cell(sized(4, formats[1]!))).toBe(24)
    expect(cell(sized(3, formats[0]!, { note: "Towns: survey not run in 2026" }))).toBe(32)
    for (const format of formats)
      for (const count of [1, 2, 3, 4]) {
        const chart = sized(count, format)
        const last = areas[count - 1]![0] as string
        const content = Math.ceil(count * chart.at("Waffle: Cities").w + (count - 1) * between)
        expect(chart.least, `${format.name} ${String(count)}`).toBe(Math.max(halfBody, content))
        if (count > 1)
          expect(right(chart.at(`Waffle: ${last}`)), `${format.name} ${String(count)}`).toBeCloseTo(right(chart.root))
      }
    expect(blocks().find(({ name }) => name === "waffle")!.minimum.w).toBe(870)
    const unplaced = (format: (typeof formats)[number]) =>
      (
        block("waffle", { waffles: areas, focus: "" }, { theme: styles[0]!.theme, size: format.size })
          .props as doom.Props
      ).origin?.form
    expect([unplaced(formats[0]!), unplaced(formats[1]!)]).toEqual([undefined, undefined])
  })
})
