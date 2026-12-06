import { propOf, strokeDash } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, styles } from "./index.js"
import { keysOf } from "./block-props.js"
import { bottom, centre, drawn, middle, right, type Box } from "./testing/drawn-chart.js"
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
  const looks = styles.flatMap(({ id, theme }) => formats.map((format) => ({ id, theme, format })))

  it.each(looks)("shows the key on the crowded radar fixture in $id / $format.name", ({ theme, format }) => {
    const names = layersOf("radar", theme, format, "legend").map(({ name }) => name)
    expect(names).toEqual(expect.arrayContaining(["Key", "Swatch: North", "Swatch: South"]))
  })

  it("uses the line key when the only separated segments crowd the spoke labels", () => {
    const chart = drawn("radar", {
      title: "Scores",
      subtitle: "",
      criteria: ["A", "B", "C", "D", "E", "F"],
      profiles: [
        ["North", [null, null, null, null, 100, 100]],
        ["South", [64, 64, 64, 64, 64, 64]],
      ],
    })
    expect(chart.has("Key")).toBe(true)
    expect(chart.text("Series: North").chars).toBe("North")
    expect(chart.text("Series: South").chars).toBe("South")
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
    expect(chart.has("Leader: North")).toBe(false)
    expect(chart.has("Leader: South")).toBe(false)
  })

  it.each(styles.map(({ id }) => id))("names both profiles beside the clearest segment in %s", (style) => {
    const chart = drawn("radar", {}, style)
    const criteria = ["Appointment access", "Intake", "Assessment", "Follow-up", "Referral closure", "Discharge"]
    const distanceToBox = (x: number, y: number, box: Box) =>
      Math.hypot(Math.max(0, box.x - x, x - right(box)), Math.max(0, box.y - y, y - bottom(box)))
    const distanceToLine = (from: Box, to: Box, label: Box) =>
      Math.min(
        ...Array.from({ length: 101 }, (_, sample) =>
          distanceToBox(
            centre(from) + ((centre(to) - centre(from)) * sample) / 100,
            middle(from) + ((middle(to) - middle(from)) * sample) / 100,
            label,
          ),
        ),
      )
    expect(chart.has("Key")).toBe(false)
    for (const [name, other, direction] of [
      ["North", "South", 1],
      ["South", "North", -1],
    ] as const) {
      const label = chart.at(`Series: ${name}`)
      expect(chart.text(`Series: ${name}`).chars).toBe(name)
      expect(chart.has(`Leader: ${name}`)).toBe(false)
      const start = chart.at(`Point: ${name} Follow-up`)
      const end = chart.at(`Point: ${name} Referral closure`)
      const x = (centre(start) + centre(end)) / 2
      const y = (middle(start) + middle(end)) / 2
      const across = middle(end) - middle(start)
      const down = centre(start) - centre(end)
      expect(direction * ((centre(label) - x) * across + (middle(label) - y) * down)).toBeGreaterThan(0)
      expect(distanceToLine(start, end, label)).toBeLessThan(label.h)
      for (const [at, criterion] of criteria.entries()) {
        const spokeName = `Criterion: ${criterion} label`
        const outer = chart.at(spokeName)
        const padding = chart.text(spokeName).padding
        const spoke = {
          x: outer.x + (padding?.l ?? 0),
          y: outer.y + (padding?.t ?? 0),
          w: outer.w - (padding?.l ?? 0) - (padding?.r ?? 0),
          h: outer.h - (padding?.t ?? 0) - (padding?.b ?? 0),
        }
        const dx = Math.max(0, spoke.x - right(label), label.x - right(spoke))
        const dy = Math.max(0, spoke.y - bottom(label), label.y - bottom(spoke))
        expect(Math.hypot(dx, dy), criterion).toBeGreaterThanOrEqual(2 * Math.max(label.h, spoke.h))
        const from = chart.at(`Point: ${other} ${criterion}`)
        const to = chart.at(`Point: ${other} ${criteria[(at + 1) % criteria.length]!}`)
        expect(distanceToLine(from, to, label), `${other} segment from ${criterion}`).toBeGreaterThanOrEqual(label.h)
      }
    }
  })

  it("numbers its rings on the score scale where the profiles leave them clear", () => {
    const chart = drawn("radar", {})
    expect(chart.text("Scale: 50").chars).toBe("50")
    expect(chart.text("Scale: 100").chars).toBe("100")
    expect(chart.problems()).toEqual([])
    const crowded = drawn("radar", { criteria: ["A", "B", "C"], profiles: [["N", [3, 3, 3]]], scaleMax: 10 })
    expect(crowded.text("Scale: 5").chars).toBe("5")
    expect(crowded.text("Scale: 10").chars).toBe("10")
    expect(crowded.has("Scale: 2.5")).toBe(false)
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

  it("uses the same unit marks in the key when the outcome names need more room", () => {
    const affected = "A missed follow-up scheduled through the patient support programme"
    const remaining = "A completed follow-up scheduled through the patient support programme"
    const chart = drawn("pictogram", {
      affected,
      remaining,
      shape: "square",
      groups: [["Clinic", [4]]],
      denominator: 20,
    })
    expect(chart.text("Affected").chars).toBe(affected)
    const marks = [
      ["Unit: Affected 1", affected],
      ["Unit: Remaining 5", remaining],
    ] as const
    const keys = keysOf(marks.map(([, label]) => label))
    for (const [at, [unit]] of marks.entries()) {
      const swatch = `Swatch: ${keys[at]!}`
      expect(chart.at(swatch)).toMatchObject({ w: chart.at(unit).w, h: chart.at(unit).h })
      expect(chart.fill(swatch)).toEqual(chart.fill(unit))
      expect(propOf(chart.node(swatch), "geometry")).toEqual(propOf(chart.node(unit), "geometry"))
    }
  })
})
