import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, style } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"

const tree = (props: object) =>
  JSON.stringify(block("architecture", props, { theme: style("house")!.theme, size: formats[0]!.size }))

const part = (name: string, layer: string, does: string) => ({
  name,
  layer,
  type: "Service",
  technology: "Node.js",
  does,
})
const line = [
  part("Tablet", "Line", "Starts batches"),
  part("PLC", "Line", "Drives pumps"),
  part("Gateway", "Edge", "Buffers readings"),
  part("Historian", "Cloud", "Stores readings"),
  part("Recipes", "Cloud", "Holds recipes"),
]
const flows = [
  { from: "Tablet", to: "PLC", says: "Starts batches" },
  { from: "PLC", to: "Gateway", says: "Sends readings" },
  { from: "Gateway", to: "Historian", says: "Forwards readings" },
  { from: "Recipes", to: "PLC", says: "Pushes recipes" },
]

describe("the architecture block", () => {
  it("draws a link inside one layer, a link that skips a layer and links with no protocol, cleanly", () => {
    const chart = drawn("architecture", { elements: line, links: flows, path: [] })
    expect(chart.problems()).toEqual([])
    const labels = flows.map(({ from, to }) => doom.propOf(chart.node(`${from} to ${to}`)!, "text")?.chars ?? "")
    expect(labels.filter((label) => label !== "")).toEqual(["Sends readings", "Forwards readings", "Pushes recipes"])
    const drawing = tree({ elements: line, links: flows, path: [] })
    expect(drawing).toContain("Key: Call or data flow entry")
    expect(drawing).not.toContain("[how]")
    expect(drawing).not.toContain("Key: Layer")
  })

  it("keeps the protocol and the key's [how] when a link gives one", () => {
    const links = flows.map((link, at) => (at === 1 ? { ...link, over: "OPC UA" } : link))
    const chart = drawn("architecture", { elements: line, links, path: [] })
    expect(chart.problems()).toEqual([])
    expect(chart.text("PLC to Gateway").chars).toBe("Sends readings [OPC UA]")
    expect(tree({ elements: line, links, path: [] })).toContain("Key: Call or data flow: what [how] entry")
  })

  it("refuses a self link and a same-layer link across a part, and refuses 200 links fast", () => {
    expect(() =>
      drawn("architecture", { elements: line, links: [{ from: "PLC", to: "PLC", says: "Checks itself" }], path: [] }),
    ).toThrow(/architecture/)
    const many = Array.from({ length: 200 }, (_, at) => ({
      from: "Tablet",
      to: "Gateway",
      says: `Sends ${String(at)}`,
    }))
    const started = performance.now()
    expect(() => drawn("architecture", { elements: line, links: many, path: [] })).toThrow(/architecture/)
    expect(performance.now() - started).toBeLessThan(1000)
  })

  it("refuses fast a cycle whose way back cannot be drawn cleanly", () => {
    const started = performance.now()
    expect(() =>
      drawn("architecture", {
        elements: line,
        links: [
          { from: "PLC", to: "Gateway", says: "Sends readings" },
          { from: "Gateway", to: "Historian", says: "Forwards readings" },
          { from: "Historian", to: "PLC", says: "Returns limits" },
        ],
        path: [],
      }),
    ).toThrow(/architecture: at 1680 px wide/)
    expect(performance.now() - started).toBeLessThan(1000)
  })

  it("refuses links that would touch and read as one line", () => {
    const layer = (name: string, parts: readonly string[]) => parts.map((each) => part(each, name, `Runs ${each}`))
    const elements = [
      ...layer("Clients", ["Web", "Mobile", "Kiosk"]),
      ...layer("Services", ["Orders", "Stock", "Billing"]),
      ...layer("Data", ["Orders DB", "Index", "Ledger"]),
    ]
    const link = (from: string, to: string) => ({ from, to, says: `Calls ${to}` })
    const links = [
      link("Mobile", "Orders"),
      link("Kiosk", "Stock"),
      link("Orders", "Stock"),
      link("Stock", "Billing"),
      link("Orders", "Orders DB"),
      link("Web", "Mobile"),
      link("Index", "Ledger"),
    ]
    let refused = ""
    try {
      drawn("architecture", { elements, links, path: [] })
    } catch (error) {
      refused = (error as Error).message
    }
    expect(refused).toMatch(/would touch and read as one line/)
  })

  it("lists the parts of a layer along their links, so a fan-out inside one layer draws", () => {
    const elements = [
      part("Tablet", "Line", "Starts batches"),
      part("PLC", "Line", "Drives pumps"),
      part("Gateway", "Edge", "Buffers readings"),
      part("Historian", "Cloud", "Stores readings"),
      part("Dashboard", "Cloud", "Shows quality"),
      part("Alerts", "Cloud", "Pages the lead"),
    ]
    const links = [
      { from: "Tablet", to: "PLC", says: "Starts batches" },
      { from: "PLC", to: "Gateway", says: "Sends readings" },
      { from: "Gateway", to: "Historian", says: "Forwards readings" },
      { from: "Historian", to: "Dashboard", says: "Feeds charts" },
      { from: "Historian", to: "Alerts", says: "Feeds alerts" },
    ]
    const chart = drawn("architecture", { elements, links, path: [] })
    expect(chart.problems()).toEqual([])
    const top = (name: string) => chart.at(name).y
    expect(top("Historian")).toBeGreaterThan(Math.min(top("Dashboard"), top("Alerts")))
    expect(top("Historian")).toBeLessThan(Math.max(top("Dashboard"), top("Alerts")))
  })
})
