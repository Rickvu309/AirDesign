import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { notesOf } from "../../../tree/index.js"

const estimate = doom.measureWith({})

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Drawn = { readonly name: string; readonly box: Box; readonly node: doom.Node; readonly size?: number }

function drawn(props: object, style = "consulting", format = formats[0]!) {
  const { theme } = styles.find(({ id }) => id === style)!
  const { size } = format
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [block("heat-map", props, { theme, size })] }] })
  const layers: Drawn[] = []
  const walk = (nodes: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of nodes) {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      const size = node.text?.lines.flatMap((line) => line.runs).find((run) => run.text.trim() !== "")?.size
      layers.push({
        name: doom.propOf(stored, "name") ?? "",
        box,
        node: stored,
        ...(size === undefined ? {} : { size }),
      })
      walk(node.children, box)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  const one = (name: string) => {
    const found = layers.filter((layer) => layer.name === name)
    expect(
      found.map(({ name: each }) => each),
      name,
    ).toEqual([name])
    return found[0]!
  }
  return {
    at: (name: string) => one(name).box,
    has: (name: string) => layers.some((layer) => layer.name === name),
    named: (role: string) => layers.filter((layer) => layer.name.startsWith(`${role}: `)),
    text: (name: string) => doom.propOf(one(name).node, "text")!,
    size: (name: string) => one(name).size,
    step: (name: string) => doom.propOf(one(name).node, "bound")?.["fills.0.color"],
    fill: (name: string) => doom.propOf(one(name).node, "fills")?.[0],
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const ages = ["18 to 34", "35 to 49", "50 to 64", "65 to 74", "75 and over"]
const regions = ["South West", "South East", "East", "Midlands", "North", "London"]
const right = (box: Box) => box.x + box.w
const step = (ramp: string, n: number) => `part.heat-cell.${ramp}.${String(n)}`
const keyed = (map: ReturnType<typeof drawn>) => [1, 2, 3, 4, 5].map((n) => map.text(`Scale step ${String(n)}`).chars)

const depots = {
  title: "",
  columns: ["Leeds", "York", "Hull", "Total"],
  rows: [
    ["Week 1", [92, 88, 75, 85]],
    ["Week 2", [94, 90, 70, 85]],
    ["Week 3", [96, 91, 64, 84]],
  ],
  apart: "Total",
}

describe("the heat map block", () => {
  it("colours every cell on one sequential scale of round steps for one measure, prints its value and writes each step's range in the key", () => {
    const map = drawn({})
    const cells = map.named("Cell")
    expect(cells).toHaveLength(ages.length * regions.length)
    expect(map.text("Cell: 18 to 34 / London").chars).toBe("9%")
    expect(map.text("Cell: 75 and over / South West").chars).toBe("83%")
    expect(map.step("Cell: 18 to 34 / London")).toBe(step("sequential", 1))
    expect(map.step("Cell: 75 and over / South West")).toBe(step("sequential", 5))
    expect(map.step("Cell: 50 to 64 / South West")).toBe(step("sequential", 3))
    expect(map.step("Cell: 35 to 49 / North")).toBe(step("sequential", 1))
    expect(map.step("Cell: 35 to 49 / Midlands")).toBe(step("sequential", 2))
    expect(keyed(map)).toEqual(["0–19%", "20–39%", "40–59%", "60–79%", "80–100%"])
    expect(map.has("Scale low")).toBe(false)
    for (const cell of cells) {
      const ratio = cell.size! / cell.box.h
      expect(ratio, cell.name).toBeGreaterThanOrEqual(0.41)
      expect(ratio, cell.name).toBeLessThanOrEqual(0.48)
    }
    expect(map.problems()).toEqual([])
  })

  it("prints larger values in taller cells when the rows fit the body, and the caption size when they do not", () => {
    const five = drawn({})
    const seven = drawn({
      rows: [
        ["18 to 24", [16, 15, 14, 13, 12, 9, 13]],
        ["25 to 34", [18, 17, 16, 15, 14, 11, 15]],
        ["35 to 49", [24, 23, 22, 20, 19, 15, 20]],
        ["50 to 64", [46, 44, 43, 40, 39, 31, 40]],
        ["65 to 74", [72, 70, 69, 66, 65, 55, 66]],
        ["75 to 84", [83, 82, 81, 79, 78, 70, 79]],
        ["85 and over", [85, 84, 83, 81, 80, 72, 81]],
      ],
    })
    expect(five.size("Cell: 18 to 34 / London")).toBeGreaterThan(seven.size("Cell: 18 to 24 / London")!)
    expect(five.at("Cell: 18 to 34 / London").h).toBeGreaterThan(seven.at("Cell: 18 to 24 / London").h)
    for (const map of [five, seven]) expect(map.problems()).toEqual([])
    const narrow = drawn({}, "consulting", formats[1]!)
    expect(narrow.at("Cell: 18 to 34 / London").h).toBe(five.at("Cell: 18 to 34 / London").h)
    expect(narrow.at("Heat map").w).toBeLessThanOrEqual(1248)
  })

  it("cites the source of the values under the grid, or leaves the line out", () => {
    const map = drawn({ source: "GP practice vaccination records, October 2025 to March 2026" })
    expect(map.text("Source").chars).toBe("Source: GP practice vaccination records, October 2025 to March 2026")
    expect(map.at("Source").y).toBeGreaterThan(map.at("Cell: 75 and over / London").y)
    expect(drawn({ source: "Source: council survey" }).text("Source").chars).toBe("Source: council survey")
    expect(drawn({}).has("Source")).toBe(false)
  })

  it("keeps the rows and columns in the order given, names each row beside its cells and each column above them", () => {
    const map = drawn({})
    const across = regions.map((region) => map.at(`Cell: 18 to 34 / ${region}`).x)
    expect(across).toEqual(across.toSorted((a, b) => a - b))
    const down = ages.map((age) => map.at(`Cell: ${age} / London`).y)
    expect(down).toEqual(down.toSorted((a, b) => a - b))
    for (const age of ages) {
      const name = map.at(`Row: ${age}`)
      const cell = map.at(`Cell: ${age} / South West`)
      expect(right(name)).toBeLessThanOrEqual(cell.x)
      expect(name.y + name.h / 2).toBeCloseTo(cell.y + cell.h / 2, 0)
    }
    for (const region of regions) {
      const header = map.at(`Column: ${region}`)
      expect(header.y + header.h).toBeLessThanOrEqual(map.at(`Cell: 18 to 34 / ${region}`).y)
      expect(map.text(`Name: ${region}`).chars).toBe(region)
    }
  })

  it("sets the total column apart after a wider gap, uncoloured, with no part in the scale", () => {
    const map = drawn({})
    const total = map.at("Value: 75 and over")
    const last = map.at("Cell: 75 and over / London")
    const pitch = map.at("Cell: 75 and over / London").x - right(map.at("Cell: 75 and over / North"))
    expect(total.x - right(last)).toBeGreaterThan(pitch)
    expect(map.text("Value: 75 and over").chars).toBe("79%")
    expect(map.fill("Value: 75 and over")).toBeUndefined()
    expect(map.has("Cell: 75 and over / Overall")).toBe(false)
    expect(map.text("Name: Overall").chars).toBe("Overall")
    const shifted = drawn({
      ...depots,
      rows: depots.rows.map(([name, values]) => [name, [...(values as number[]).slice(0, 3), 1000]]),
    })
    expect(shifted.step("Cell: Week 3 / Hull")).toBe(step("sequential", 1))
    expect(shifted.step("Cell: Week 3 / Leeds")).toBe(step("sequential", 4))
    expect(keyed(shifted)).toEqual(["60–69%", "70–79%", "80–89%", "90–99%", "100–110%"])
  })

  it("runs a diverging scale two ways from a stated midpoint, the midpoint in the neutral middle step", () => {
    const map = drawn({
      title: "",
      subtitle: "Purchasing managers' index by sector and quarter, 2026, 50 = no change",
      columns: ["Q1", "Q2", "Q3", "Q4"],
      rows: [
        ["Services", [52, 54, 56, 58]],
        ["Retail", [48, 50, 51, 53]],
        ["Factories", [44, 46, 49, 50]],
      ],
      apart: "",
      midpoint: 50,
      suffix: "",
    })
    expect(map.step("Cell: Retail / Q2")).toBe(step("diverging", 3))
    expect(map.step("Cell: Factories / Q4")).toBe(step("diverging", 3))
    expect(map.step("Cell: Factories / Q1")).toBe(step("diverging", 2))
    expect(map.step("Cell: Services / Q4")).toBe(step("diverging", 5))
    expect(map.step("Cell: Retail / Q1")).toBe(step("diverging", 3))
    expect(map.step("Cell: Factories / Q2")).toBe(step("diverging", 2))
    expect(map.step("Cell: Services / Q2")).toBe(step("diverging", 4))
    expect(keyed(map)).toEqual(["40–43", "44–47", "48–52", "53–56", "57–60"])
    expect(map.problems()).toEqual([])
  })

  it("signs every change on a scale that runs two ways from zero", () => {
    const map = drawn({
      ...depots,
      rows: [
        ["Week 1", [4, 0, -6, 0]],
        ["Week 2", [6, 3, -4, 1]],
        ["Week 3", [8, 5, -1, 3]],
      ],
      midpoint: 0,
    })
    expect(map.text("Cell: Week 1 / Leeds").chars).toBe("+4%")
    expect(map.text("Cell: Week 1 / York").chars).toBe("0%")
    expect(map.text("Cell: Week 1 / Hull").chars).toBe("−6%")
    expect(map.text("Value: Week 2").chars).toBe("+1%")
    expect(keyed(map)).toEqual(["−10 to −7%", "−6 to −3%", "−2 to +2%", "+3 to +6%", "+7 to +10%"])
  })

  it("keeps the named rows and columns on the scale and fades the rest", () => {
    const map = drawn({ focus: ["London", "75 and over"] })
    expect(map.fill("Cell: 18 to 34 / London")).not.toHaveProperty("opacity")
    expect(map.fill("Cell: 75 and over / South East")).not.toHaveProperty("opacity")
    expect(map.fill("Cell: 18 to 34 / South East")).toMatchObject({ opacity: 0.3 })
    expect(map.text("Name: London").spans).toMatchObject([{ end: 6, bold: true }])
    expect(map.text("Name: South East").spans.some((span) => span.bold === true)).toBe(false)
    expect(map.problems()).toEqual([])
  })

  it("draws a missing value off the scale with a dash, explained in a note", () => {
    const missing = {
      ...depots,
      rows: [depots.rows[0], ["Week 2", [94, null, 70, 85]], depots.rows[2]],
      note: "York, week 2: scanners down, no count",
    }
    const map = drawn(missing)
    expect(map.text("Cell: Week 2 / York").chars).toBe("n/a")
    expect(map.fill("Cell: Week 2 / York")).toMatchObject({ color: { var: "background" } })
    expect(map.text("Note").chars.replace(/\u00a0/gu, " ")).toBe("York, week 2: scanners down, no count")
    expect(map.problems()).toEqual([])
    expect(notesOf(() => drawn(missing))).toEqual([])
    let silent: ReturnType<typeof drawn> | undefined
    expect(notesOf(() => (silent = drawn({ ...missing, note: "" })))).toEqual([
      { field: "note", code: "block-form", note: expect.stringContaining("Give the reason in note") },
    ])
    expect(silent!.text("Cell: Week 2 / York").chars).toBe("n/a")
    expect(silent!.problems()).toEqual([])
  })

  it("draws in every style and format with no problems and the printed values inside the expert size range", () => {
    for (const { id } of styles)
      for (const format of formats) {
        const map = drawn({}, id, format)
        expect(map.problems(), `${id} ${format.name}`).toEqual([])
        for (const cell of map.named("Cell")) {
          const ratio = cell.size! / cell.box.h
          expect(ratio >= 0.41 && ratio <= 0.48, `${id} ${format.name} ${cell.name} ${String(ratio)}`).toBe(true)
        }
      }
  })

  const grid = (rows: number, columns: number) => ({
    ...depots,
    apart: "",
    columns: Array.from({ length: columns }, (_, at) => `W${String(at + 1)}`),
    rows: Array.from({ length: rows }, (_, at) => [
      `Store ${String(at + 1)}`,
      Array.from({ length: columns }, (_, col) => at + col),
    ]),
  })

  it("notes a grid too small or too wide to read well, draws it, and refuses by height rows that cannot fit", () => {
    expect(notesOf(() => drawn(grid(3, 3)))).toEqual([])
    expect(() => drawn(grid(17, 5))).toThrow(/needs \d+ px of height/)
    expect(() => drawn(grid(5, 24))).toThrow(/heat-map: columns must be a list of 1 to 23/)
  })

  for (const [rows, columns, field, said] of [
    [1, 1, "rows", "1 row and 1 column make a thin heat map"],
    [2, 5, "rows", "2 rows and 5 columns make a thin heat map"],
    [3, 2, "columns", "3 rows and 2 columns make a thin heat map"],
    [5, 21, "columns", "5 rows and 21 columns are more than the 16 rows and 20 columns"],
    [5, 23, "columns", "5 rows and 23 columns are more than"],
  ] as const)
    it(`notes a grid too small or too wide to read well, draws it, and refuses by height rows that cannot fit: ${String(said)}`, () => {
      let map: ReturnType<typeof drawn> | undefined
      expect(notesOf(() => (map = drawn(grid(rows, columns))))).toEqual([
        { field, code: "block-count", note: expect.stringContaining(said) },
      ])
      expect(map!.problems(), said).toEqual([])
    })

  it("refuses columns in different units, a row whose values do not match the columns, and names outside the grid", () => {
    expect(() =>
      drawn({
        ...depots,
        columns: ["Sales ($M)", "Margin (%)", "Staff (count)", "Total"],
      }),
    ).toThrow(/heat map: the names give the units \$M, %, count.*one heat map per measure/)
    expect(() => drawn({ ...depots, rows: [...depots.rows.slice(0, 2), ["Week 3", [1, 2]]] })).toThrow(
      /heat map: give "Week 3" one value per column, 4 values/,
    )
    expect(() => drawn({ ...depots, apart: "Average" })).toThrow(/heat map: apart must be "" or one of/)
    expect(() => drawn({ ...depots, focus: ["Bristol"] })).toThrow(/heat map: focus must name rows or columns/)
    expect(() =>
      drawn({ ...depots, rows: [["Week 1", ["yes", "no", "partly", "yes"]], ...depots.rows.slice(1)] }),
    ).toThrow(/scorecard/)
  })
})
