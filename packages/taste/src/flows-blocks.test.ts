import { propOf, strokeDash } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, styles } from "./index.js"
import { bottom, centre, drawn, middle, right } from "./testing/drawn-chart.js"
import { layersOf } from "./testing/layers.js"
import { refusal } from "./testing/refusal.js"

const theme = styles[0]!.theme
const format = formats[0]!
const deck = { theme, size: format.size }

describe("sankey", () => {
  const stages = ["Source", "Transfer", "Use"]
  const nodes = [
    { stage: "Source", name: "Supply" },
    { stage: "Transfer", name: "Plant" },
    { stage: "Use", name: "Demand" },
  ]
  const incoming = { from: "Supply", to: "Plant", amount: "10" }

  it("shows short headcounts in full with the same unit at both ends", () => {
    const labels = layersOf("sankey", theme, format)
    expect(labels.find(({ name }) => name === "Node label: Passengers")?.chars).toMatch(/1,316$/)
    expect(labels.find(({ name }) => name === "Node label: Passengers who survived")?.chars).toMatch(/499$/)
  })

  it("requires a named exit for any unaccounted transfer", () => {
    expect(
      refusal("sankey", { stages, nodes, flows: [incoming, { from: "Plant", to: "Demand", amount: "9" }] }).message,
    ).toMatch(/Plant.*loss/)
  })

  it("refuses negative and backwards flows", () => {
    expect(refusal("sankey", { stages, nodes, flows: [{ ...incoming, amount: "-10" }] }).message).toMatch(/positive/)
    expect(
      refusal("sankey", { stages, nodes, flows: [{ from: "Plant", to: "Supply", amount: "10" }] }).message,
    ).toMatch(/next stage/)
  })

  it("refuses ribbons whose start and end orders would cross", () => {
    const nodes = [
      { stage: "Source", name: "A" },
      { stage: "Source", name: "B" },
      { stage: "Use", name: "C" },
      { stage: "Use", name: "D" },
    ]
    expect(
      refusal("sankey", {
        stages: ["Source", "Use"],
        nodes,
        flows: [
          { from: "A", to: "D", amount: "1" },
          { from: "B", to: "C", amount: "1" },
        ],
      }).message,
    ).toMatch(/cross/)
  })
  it("fits four stages in a wide slide and asks to split them in 4:3", () => {
    const stages = ["Supply", "Transfer", "Delivery", "Use"]
    const nodes = stages.map((stage) => ({ stage, name: `${stage} node` }))
    const flows = nodes.slice(1).map(({ name }, at) => ({ from: nodes[at]!.name, to: name, amount: "10" }))
    const props = { stages, nodes, flows }
    expect(block("sankey", props, { ...deck, room: { w: 1500, h: 600 } }).name).toBe("Sankey")
    const standard = formats.find(({ name }) => name === "standard")!
    expect(() => block("sankey", props, { theme, size: standard.size })).toThrow(/4:3.*three stages/)
  })
})

describe("radar", () => {
  it("uses the line key when profile names crowd the spoke labels", () => {
    const chart = drawn("radar", {})
    expect(chart.has("Key")).toBe(true)
    expect(chart.text("Key: North").chars).toBe("North")
    expect(chart.text("Key: South").chars).toBe("South")
    for (const [name, dash] of [
      ["North", "solid"],
      ["South", "dash"],
    ]) {
      const swatch = chart.node(`Swatch: ${name}`)
      expect(propOf(swatch, "stroke")?.dash).toBe(dash)
      expect(propOf(swatch, "strokes")).toEqual(propOf(chart.node(`Profile: ${name}`), "strokes"))
    }
    const [dash, gap] = strokeDash(propOf(chart.node("Swatch: South"), "stroke")!)
    expect(chart.at("Swatch: South").w).toBeGreaterThanOrEqual(2 * dash! + gap!)
    expect(chart.has("Series: North")).toBe(false)
    expect(chart.has("Series: South")).toBe(false)
    expect(chart.has("Leader: North")).toBe(false)
    expect(chart.has("Leader: South")).toBe(false)
  })

  it("keeps a direct name near its outermost point when the spoke labels are clear", () => {
    const chart = drawn("radar", { profiles: [["N", [10, 0, 0, 0, 0, 0]]] })
    expect(chart.has("Key")).toBe(false)
    expect(chart.has("Leader: N")).toBe(false)
    const label = chart.at("Series: N")
    const point = chart.at("Point: N Appointment access")
    const distance = Math.hypot(
      Math.max(0, label.x - centre(point), centre(point) - right(label)),
      Math.max(0, label.y - middle(point), middle(point) - bottom(label)),
    )
    expect(distance).toBeLessThanOrEqual(label.h)
  })

  it("uses the shared legend when the outermost points leave no room to identify the lines", () => {
    const chart = drawn("radar", {
      profiles: [
        ["North", [0, 0, 0, 90, 0, 0]],
        ["South", [0, 0, 0, 90, 0, 0]],
      ],
    })
    expect(chart.has("Key")).toBe(true)
    expect(chart.has("Series: North")).toBe(false)
    expect(chart.has("Series: South")).toBe(false)
  })

  it("refuses out-of-scale scores and excess spokes or profiles", () => {
    expect(refusal("radar", { criteria: ["A", "B", "C"], profiles: [["Plant", [0, 50, 101]]] }).message).toMatch(
      /scale/,
    )
    expect(refusal("radar", { criteria: Array.from({ length: 9 }, (_, at) => `Criterion ${at}`) }).message).toMatch(
      /aligned bars or a dot plot/,
    )
    expect(
      refusal("radar", {
        profiles: [
          ["A", []],
          ["B", []],
          ["C", []],
        ],
      }).message,
    ).toMatch(/panels/)
  })

  it("keeps the spoke, skips the missing point and names it", () => {
    const tree = block(
      "radar",
      { criteria: ["Intake", "Review", "Release"], profiles: [["Plant", [40, null, 80]]] },
      deck,
    )
    expect(JSON.stringify(tree)).toMatch(/Plant: Review score\s+unavailable/)
    const draw = JSON.stringify(tree.children)
    expect(draw).toContain("Criterion: Review")
    expect(draw).not.toContain("Point: Plant Review")
  })
})

describe("pictogram", () => {
  it("draws a whole unit for every count and gives the remainder its own frame", () => {
    const layers = layersOf("pictogram", theme, format)
    const array = layers.find(({ name }) => name === "Array: Riverside Clinic")
    const units = layers.filter(({ name, parent }) => name.startsWith("Unit: ") && parent === array?.id)
    expect(units).toHaveLength(100)
    expect(units.filter(({ name }) => name.includes("Affected"))).toHaveLength(23)
    expect(units.filter(({ name }) => name.includes("Remaining"))).toHaveLength(77)
    expect(new Set(units.map(({ box }) => box.w))).toHaveLength(1)
  })

  it("refuses parts of an icon and denominators above the cap", () => {
    expect(refusal("pictogram", { groups: [["Clinic", [23.5]]] }).message).toMatch(/whole count/)
    expect(refusal("pictogram", { denominator: 101 }).message).toMatch(/bar or value label/)
  })
})
