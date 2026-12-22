import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, style } from "../../../index.js"
import { notesOf } from "../../../tree/index.js"

const estimate = doom.measureWith({})

function drawn(props: object) {
  const { theme } = style("consulting")!
  const { size } = formats[0]!
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [block("treemap", props, { theme, size })] }] })
  const fold = grown.doom
  const stored = (node: doom.Resolved) => fold.nodes.get(node.id as doom.NodeId)!
  const nameOf = (node: doom.Resolved) => doom.propOf(stored(node), "name") ?? ""
  const layers = doom.resolveSlide(fold, grown.slides[0]!, estimate)[0]!
  const plot = layers.children.find((node) => nameOf(node) === "Plot")!
  const tiles = plot.children.map((node) => ({ name: nameOf(node).replace("Tile: ", ""), box: node.box, node }))
  const note = layers.children.find((node) => nameOf(node) === "Note")
  return {
    plot,
    tiles,
    fill: (name: string) => doom.propOf(stored(tiles.find((tile) => tile.name === name)!.node), "fills")?.[0],
    note: note === undefined ? undefined : doom.propOf(stored(note), "text")?.chars.replace(/\s/gu, " "),
    problems: () => doom.layoutProblems(fold, grown.slides, estimate, problemRules),
  }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return (error as Error).message
  }
  throw new Error(`treemap drew ${JSON.stringify(props)}`)
}

const parts = [
  ["Rent", 40],
  ["Staff", 30],
  ["Energy", 20],
  ["Travel", 10],
]

describe("the treemap", () => {
  it("sizes each box by its value inside one rectangle, falling in reading order from the top left, and prints the total", () => {
    const chart = drawn({ rows: parts, focus: "" })
    const area = ({ w, h }: { w: number; h: number }) => w * h
    const areas = chart.tiles.map(({ box }) => area(box))
    const whole = areas.reduce((sum, each) => sum + each, 0)
    chart.tiles.forEach((_, at) => expect(areas[at]! / whole).toBeCloseTo((parts[at]![1] as number) / 100, 1))
    expect(chart.tiles.map(({ name }) => name)).toEqual(["Rent", "Staff", "Energy", "Travel"])
    const reading = chart.tiles.toSorted((a, b) => a.box.y - b.box.y || a.box.x - b.box.x).map(({ name }) => name)
    expect(reading).toEqual(["Rent", "Staff", "Energy", "Travel"])
    expect(chart.tiles[0]!.box.x).toBeLessThan(4)
    expect(chart.tiles[0]!.box.y).toBeLessThan(4)
    for (const { box } of chart.tiles) {
      expect(box.x + box.w).toBeLessThanOrEqual(chart.plot.box.w + 1)
      expect(box.y + box.h).toBeLessThanOrEqual(chart.plot.box.h + 1)
    }
    for (const { box } of drawn({}).tiles) expect(Math.max(box.w / box.h, box.h / box.w)).toBeLessThan(4)
    expect(chart.note).toBe("Total 100")
    expect(chart.problems()).toEqual([])
  })

  it("leaves a gap between neighbouring boxes and colours only the box the title names", () => {
    const chart = drawn({ rows: parts, focus: "Staff" })
    const [rent, staff] = chart.tiles
    expect(staff!.box.x - (rent!.box.x + rent!.box.w)).toBeGreaterThan(0)
    expect(chart.fill("Staff")).not.toEqual(chart.fill("Rent"))
    expect(chart.fill("Rent")).toEqual(chart.fill("Travel"))
  })

  it("leaves a part with no value out of the boxes and says why in the note", () => {
    const chart = drawn({ rows: [...parts, ["Other", null]], focus: "", note: "Other: not yet booked" })
    expect(chart.tiles.map(({ name }) => name)).not.toContain("Other")
    expect(chart.note).toBe("Total 100. Other: not yet booked")
    expect(refusal({ rows: [...parts, ["Other", null]], focus: "" })).toMatch(/say in the note/u)
  })

  it("refuses what a treemap cannot show, with what to use instead", () => {
    expect(refusal({ rows: [...parts.slice(0, 3), ["Travel", -10]], focus: "" })).toMatch(/waterfall/u)
    expect(refusal({ rows: [...parts, ["Post", 0]], focus: "" })).toMatch(/"Post" is zero and has no area/u)
  })

  it("notes fewer than four parts or more than fifteen, and draws a box for each", () => {
    expect(notesOf(() => drawn({}))).toEqual([])
  })

  for (const count of [1, 3, 16, 30])
    it(`notes fewer than four parts or more than fifteen, and draws a box for each: ${String(count)}`, () => {
      const rows = Array.from({ length: count }, (_, at) => [`Part ${String(at + 1)}`, 10])
      let chart: ReturnType<typeof drawn> | undefined
      expect(notesOf(() => (chart = drawn({ rows, focus: "" })))).toEqual([
        {
          field: "rows",
          code: "block-count",
          note: expect.stringMatching(count < 4 ? /share box, a pie/u : /^\d+ boxes are more than the 15.*Other/u),
        },
      ])
      expect(chart!.tiles).toHaveLength(count)
      expect(chart!.problems(), String(count)).toEqual([])
    })

  it("notes a part under 3% and draws it while its label fits, and refuses the box once it does not", () => {
    const small = (value: number) => ({
      rows: [
        ["Rent", 50],
        ["Staff", 30],
        ["Energy", 20 - value],
        ["Post", value],
      ],
      focus: "",
    })
    let chart: ReturnType<typeof drawn> | undefined
    expect(notesOf(() => (chart = drawn(small(2))))).toEqual([
      { field: "rows", code: "block-form", note: expect.stringContaining('"Post" is under 3%') },
    ])
    expect(chart!.tiles).toHaveLength(4)
    expect(chart!.problems()).toEqual([])
    expect(refusal(small(0.2))).toMatch(/^treemap: at \d+ px wide/u)
  })
})
