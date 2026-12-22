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
    slides: [{ children: [block("kpi-dashboard", props, { theme, size })] }],
  })
  const fold = grown.doom
  const stored = (node: doom.Resolved) => fold.nodes.get(node.id as doom.NodeId)!
  const nameOf = (node: doom.Resolved) => doom.propOf(stored(node), "name") ?? ""
  const flat = (nodes: readonly doom.Resolved[], at: string): { path: string; node: doom.Resolved }[] =>
    nodes.flatMap((node) => {
      const path = at === "" ? nameOf(node) : `${at}/${nameOf(node)}`
      return [{ path, node }, ...flat(node.children, path)]
    })
  const layers = flat(doom.resolveSlide(fold, grown.slides[0]!, estimate), "")
  const find = (end: string) => layers.find(({ path }) => path.endsWith(end))
  return {
    has: (end: string) => find(end) !== undefined,
    words: (end: string) => doom.propOf(stored(find(end)!.node), "text")?.chars,
    ink: (end: string) => doom.propOf(stored(find(end)!.node), "text")?.spans[0]?.color,
    tiles: () =>
      layers.filter(({ path }) => /^KPI dashboard\/Tiles\/Tile: [^/]+$/u.test(path)).map(({ node }) => node.box),
    problems: () => doom.layoutProblems(fold, grown.slides, estimate, problemRules),
  }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return (error as Error).message
  }
  throw new Error(`kpi-dashboard drew ${JSON.stringify(props)}`)
}

const three = [
  { name: "Orders shipped on time", unit: "%", target: 95, values: [93.5, 94.1, 95.6, 96.2] },
  { name: "Average days to deliver", unit: " days", target: 3, better: "down", values: [3.4, 3.3, 3.1, 3.2] },
  { name: "Parcels lost", values: [41, 37, 35, 30] },
]
const many = (count: number) =>
  Array.from({ length: count }, (_, at) => ({ name: `Site ${String(at + 1)} orders`, values: [4, 5, 6, 7] }))

describe("the KPI dashboard", () => {
  it("gives each tile its name, latest figure and one comparison: the target, or else the period before", () => {
    const board = drawn({ periods: months, measures: three })
    expect(board.words("Tile: Orders shipped on time/Name")).toBe("Orders shipped on time")
    expect(board.words("Tile: Orders shipped on time/Figure/Number")).toBe("96.2%")
    expect(board.words("Tile: Orders shipped on time/Change/Delta")).toBe("+1.2\u00a0pts")
    expect(board.words("Tile: Orders shipped on time/Change/Against")).toBe("vs target")
    expect(board.has("Tile: Orders shipped on time/Trend/Reference")).toBe(true)
    expect(board.words("Tile: Parcels lost/Change/Delta")).toBe("−5")
    expect(board.words("Tile: Parcels lost/Change/Against")).toBe("vs Sep")
    expect(board.has("Tile: Parcels lost/Trend/Reference")).toBe(false)
    expect(board.problems()).toEqual([])
  })

  it("marks and colours only the tiles that miss their target, and explains the mark once", () => {
    const board = drawn({ periods: months, measures: three })
    expect(board.has("Tile: Average days to deliver/Figure/Status")).toBe(true)
    expect(board.has("Tile: Orders shipped on time/Figure/Status")).toBe(false)
    expect(board.has("Tile: Parcels lost/Figure/Status")).toBe(false)
    expect(board.ink("Tile: Average days to deliver/Change/Delta")).not.toEqual(
      board.ink("Tile: Orders shipped on time/Change/Delta"),
    )
    expect(board.ink("Tile: Orders shipped on time/Change/Delta")).toEqual(board.ink("Tile: Parcels lost/Change/Delta"))
    expect(board.words("Caution key: Misses its target")).toBe("Misses its target")
    expect(board.words("Key/Note")).toBe(
      "Figures for Oct, as of 7 Nov 2025; trends since Jul, each on its own scale, with the target in grey.",
    )
  })

  it("sets the tiles on one grid of equal columns, the rows as full as the count allows", () => {
    const across = (count: number) =>
      new Set(
        drawn({ periods: months, measures: many(count) })
          .tiles()
          .map(({ x }) => x),
      ).size
    expect([3, 4, 5, 6, 7, 8].map(across)).toEqual([3, 4, 3, 3, 4, 4])
    const tiles = drawn({}).tiles()
    for (const tile of tiles) expect(tile.w).toBe(tiles[0]!.w)
    for (const tile of tiles.filter(({ y }) => y === tiles[0]!.y)) expect(tile.h).toBe(tiles[0]!.h)
  })

  it("keeps a tile with no latest figure, says so, and gives it no mark", () => {
    const board = drawn({
      periods: months,
      measures: [...three.slice(0, 2), { ...three[2], target: 20, values: [41, 37, 35, null] }],
    })
    expect(board.words("Tile: Parcels lost/Figure/Number")).toBe("No data for Oct")
    expect(board.has("Tile: Parcels lost/Figure/Status")).toBe(false)
    expect(board.has("Tile: Parcels lost/Change")).toBe(false)
    expect(board.problems()).toEqual([])
  })

  it("refuses no measures and grouped measures, with what to do", () => {
    expect(refusal({ periods: months, measures: [] })).toMatch(/at least one measure/u)
    expect(refusal({ periods: months, measures: three.map((measure) => ({ ...measure, group: "Delivery" })) })).toMatch(
      /measures/u,
    )
  })

  it("claims no trend in its footer when two periods draw none", () => {
    const short = {
      periods: months.slice(0, 2),
      measures: three.map((each) => ({ ...each, values: each.values.slice(0, 2) })),
    }
    expect(drawn(short).words("Note")).toMatch(/^[^;]*\.$/u)
  })

  const long = Array.from({ length: 96 }, (_, at) => `Week ${String(at + 1)}`)

  const weekly = many(4).map((measure) => ({ ...measure, values: long.map((_, at) => 40.13 + ((at * 7.31) % 11)) }))

  it("notes too few or too many tiles or periods, draws them, and refuses by height what cannot fit", () => {
    expect(notesOf(() => drawn({}))).toEqual([])
    expect(refusal({ periods: months, measures: many(24) })).toMatch(/kpi-dashboard: .*slide's body holds/u)
  })

  for (const [props, field, said] of [
    [{ periods: months, measures: three.slice(0, 1) }, "measures", "1 measure makes a thin dashboard"],
    [{ periods: months, measures: three.slice(0, 2) }, "measures", "kpi-with-trend"],
    [{ periods: months, measures: many(9) }, "measures", "9 measures are more than the 8"],
    [{ periods: months, measures: many(10) }, "measures", "10 measures are more than the 8"],
    [
      { periods: months.slice(0, 2), measures: three.map((each) => ({ ...each, values: each.values.slice(0, 2) })) },
      "periods",
      "2 periods are too few for a trend",
    ],
    [{ periods: long, measures: weekly }, "periods", "96 periods are more than the 48"],
  ] as const)
    it(`notes too few or too many tiles or periods, draws them, and refuses by height what cannot fit: ${String(said)}`, () => {
      let board: ReturnType<typeof drawn> | undefined
      expect(notesOf(() => (board = drawn(props)))).toEqual([
        { field, code: "block-count", note: expect.stringContaining(said) },
      ])
      expect(board!.tiles()).toHaveLength(props.measures.length)
      expect(board!.problems(), said).toEqual([])
    })
})
