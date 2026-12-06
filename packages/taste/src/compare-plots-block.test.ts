import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, styles, variablesOf } from "./index.js"
import { layersOf } from "./testing/layers.js"
import { nearbyOfferings, sampleOf } from "./testing/samples.js"

const { size } = formats[0]!
const { theme } = styles[0]!

function placed(name: string, props: object, room?: { w: number; h: number }) {
  return block(name, props, { theme, size, ...(room === undefined ? {} : { room }) })
}

const deckWith = (name: string, props: object) =>
  doom.doomFromTree({ size, theme, slides: [{ children: [placed(name, props)] }] }).doom

function words(name: string, props: object) {
  const deck = deckWith(name, props)
  return new Map(
    [...deck.nodes.values()].flatMap((node) => {
      const text = doom.propOf(node, "text")
      return text === undefined ? [] : [[doom.propOf(node, "name"), text.chars]]
    }),
  )
}

it.each([
  ["benchmark-table", undefined, "North East has the most GP visits per person"],
  ["comparison", undefined, "Building saves $2.7M over three years"],
  ["comparison", "versus", "Shared dispatch would assign jobs as calls arrive"],
  ["scenario-comparison", undefined, "2028 operating profit ranges from $31m to $62m"],
  ["two-by-two", undefined, "Invest in the Nordics and Benelux"],
])("shows the finding on the %s judged sample (%s)", (name, variant, title) => {
  expect(words(name, sampleOf(name, variant)).get("Title")).toBe(title)
})

it("separates the two-by-two title from its axis with the chart gap", () => {
  for (const format of formats) {
    const layers = layersOf("two-by-two", theme, format)
    const title = layers.find(({ name }) => name === "Title")!
    const axis = layers.find(({ name }) => name === "Y name")!
    const gap = variablesOf(theme, format.size)["gap.group"]
    expect(axis.box.y - (title.box.y + title.box.h)).toBe(gap)
  }
})

describe("positioning map", () => {
  it("sends two players to head to head and larger sets to a comparison", () => {
    expect(() =>
      placed("positioning-map", {
        items: [
          ["A", 1, 1],
          ["B", 2, 2],
        ],
      }),
    ).toThrow(/head to head/u)
    const items = Array.from({ length: 12 }, (_, i) => [String(i), i, i])
    expect(() => placed("positioning-map", { focal: "0", items })).toThrow(/comparison/u)
  })

  it("uses the linked marker's ink for the exact location when its number needs a leader", () => {
    const deck = deckWith("positioning-map", nearbyOfferings)
    const fillsOf = (name: string) =>
      doom.propOf(
        [...deck.nodes.values()].find((node) => doom.propOf(node, "name") === name),
        "fills",
      )
    for (const player of ["Hazel", "Rowan"]) {
      const marker = fillsOf(`Marker: ${player}`)
      expect(marker).toBeDefined()
      expect(fillsOf(`Point: ${player}`)).toEqual(marker)
    }
    expect(fillsOf("Point: Hazel")).not.toEqual(fillsOf("Point: Rowan"))
  })

  it("lists every coincident player and separates an unplotted player", () => {
    const items = [
      ["A", 1, 1],
      ["B", 1, 1],
      ["C", 3, 4],
      ["D", 5, 2],
      ["E", null, 4],
    ]
    const labels = words("positioning-map", { focal: "A", items })
    expect(labels.get("Player: A")).toBe("1  A")
    expect(labels.get("Player: B")).toBe("1  B")
    expect(labels.get("Marker: B")).toBeUndefined()
    expect(labels.get("Unplotted")).toContain("E")
  })
})

describe("risk matrix", () => {
  it("puts shared risks in one cell, with unassessed risks in the key", () => {
    const risks = [
      ["P", 2, 4],
      ["Q", 2, 4],
      ["R", null, 1],
    ]
    const labels = words("risk-matrix", { risks })
    expect(labels.get("Cell: 2 / 4")).toBe("R1 · R2")
    expect(labels.get("Risk: R")).toContain("Unassessed")
  })

  it("names the lowest and highest likelihood scores and states the period", () => {
    const labels = words("risk-matrix", {})
    expect(labels.get("Likelihood axis")).toBe("Likelihood (1 lowest, 5 highest)")
    expect(labels.get("Subtitle")).toContain("at least one event in the next 12\u00a0months")
  })

  it("holds twelve risks, including a cell with three two-digit IDs", () => {
    const scores = [
      [1, 1],
      [2, 1],
      [3, 1],
      [4, 1],
      [5, 1],
      [1, 2],
      [2, 2],
      [3, 2],
      [4, 2],
      [5, 5],
      [5, 5],
      [5, 5],
    ]
    const risks = scores.map(([x, y], i) => [`Risk ${String(i + 1)}`, x, y])
    expect(words("risk-matrix", { risks }).get("Cell: 5 / 5")).toBe("R10 R11\nR12")
    expect(() => placed("risk-matrix", { risks }, { w: 1176, h: 672 })).not.toThrow()
  })

  it("refuses out-of-range scores and overfull cells", () => {
    expect(() => placed("risk-matrix", { risks: [["A", 6, 1]] })).toThrow(/1 to 5/u)
    const risks = ["A", "B", "C", "D"].map((name) => [name, 2, 4])
    expect(() => placed("risk-matrix", { risks })).toThrow(/risk register/u)
  })
})

describe("gap analysis", () => {
  it("uses direction to name the outcome, and distinguishes missing values from zero", () => {
    const rows = [
      ["A", 0, 4],
      ["B", 9, 4],
      ["C", null, 4],
      ["D", 4, 4],
    ]
    const labels = words("gap-analysis", { rows, better: "lower", suffix: "" })
    expect(labels.get("Current value: A")).toBe("Current 0")
    expect(labels.get("Gap: A")).toContain("Ahead")
    expect(labels.get("Gap: B")).toContain("Shortfall")
    expect(labels.get("Current value: C")).toBe("Current x")
    expect(labels.get("Gap: C")).toBe("Not comparable")
    expect(labels.get("Gap: D")).toContain("Met")
  })

  it("puts gap labels outside the differences and beside missing values", () => {
    const layers = layersOf("gap-analysis", theme, formats[0]!)
    const box = (name: string) => layers.find((layer) => layer.name === name)!.box
    const harbor = box("Difference: Harbor")
    const north = box("Difference: North")
    for (const [depot, mark] of [
      ["Harbor", harbor],
      ["North", north],
    ] as const) {
      const label = box(`Gap: ${depot}`)
      expect(label.y + label.h / 2).toBeCloseTo(mark.y + mark.h / 2)
    }
    expect(box("Gap: Harbor").x).toBeCloseTo(harbor.x + harbor.w)
    expect(box("Gap: North").x).toBeCloseTo(north.x + north.w)
    for (const depot of ["Central", "East"]) {
      const current = box(`Current value: ${depot}`)
      const target = box(`Target value: ${depot}`)
      const label = box(`Gap: ${depot}`)
      expect(label.y + label.h / 2).toBeCloseTo((current.y + current.h / 2 + target.y + target.h / 2) / 2)
    }
    const centralTarget = box("Target bar: Central")
    expect(box("Gap: Central").x).toBeCloseTo(centralTarget.x + centralTarget.w)
    expect(box("Gap: East").x).toBeCloseTo(box("Current value: East").x)
  })

  it("centres depot names and leaves more space between depots than between paired bars", () => {
    const layers = layersOf("gap-analysis", theme, formats[0]!)
    const box = (name: string) => layers.find((layer) => layer.name === name)!.box
    const harborCurrent = box("Current bar: Harbor")
    const harborTarget = box("Target bar: Harbor")
    const northCurrent = box("Current bar: North")
    const inside = harborTarget.y - harborCurrent.y - harborCurrent.h
    const between = northCurrent.y - harborTarget.y - harborTarget.h
    expect(between).toBeGreaterThan(inside)
    for (const depot of ["Harbor", "North", "Central", "East"]) {
      const name = box(`Outcome: ${depot}`)
      const gap = box(`Gap: ${depot}`)
      expect(name.y + name.h / 2).toBeCloseTo(gap.y + gap.h / 2)
    }
  })

  it("fits two paired outcomes at the smallest box and six in the slide body", () => {
    const rows = Array.from({ length: 6 }, (_, i) => [`Depot ${String(i + 1)}`, 25 + i, 40])
    expect(() => placed("gap-analysis", { rows: rows.slice(0, 2) }, { w: 960, h: 400 })).not.toThrow()
    expect(() => placed("gap-analysis", { rows }, { w: 960, h: 680 })).not.toThrow()
  })

  it("directs seven rows to the table block", () => {
    const rows = Array.from({ length: 7 }, (_, i) => [String(i), 1, 2])
    expect(() => placed("gap-analysis", { rows })).toThrow(/table/u)
  })
})
