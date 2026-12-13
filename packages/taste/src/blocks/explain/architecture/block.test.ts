import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { layersOf } from "../../../testing/layers.js"
import { block, formats, style, styles } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"

const tree = (props: object) =>
  JSON.stringify(block("architecture", props, { theme: style("house")!.theme, size: formats[0]!.size }))

const layers = (props: object) => {
  const chart = drawn("architecture", props)
  const look = (name: string) => {
    const node = chart.node(name)!
    return {
      fills: doom.propOf(node, "fills"),
      strokes: doom.propOf(node, "strokes"),
      stroke: doom.propOf(node, "stroke"),
    }
  }
  return {
    has: chart.has,
    lit: (name: string) =>
      look(name).fills?.some(
        (paint) =>
          paint.kind === "solid" &&
          typeof paint.color === "object" &&
          "var" in paint.color &&
          paint.color.var === "text" &&
          !paint.opacity,
      ) ||
      (look(name).strokes?.some(
        (paint) =>
          paint.kind === "solid" &&
          typeof paint.color === "object" &&
          "var" in paint.color &&
          paint.color.var === "accent2",
      ) ??
        false),
    look,
    names: (pattern: RegExp) => pattern.test(tree(props)),
  }
}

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
    expect(drawing).not.toContain("protocol")
    expect(drawing).not.toContain("Key: Layer")
  })

  it("keeps the protocol alongside the action without adding brackets", () => {
    const links = flows.map((link, at) => (at === 1 ? { ...link, over: "OPC UA" } : link))
    const chart = drawn("architecture", { elements: line, links, path: [] })
    expect(chart.problems()).toEqual([])
    expect(chart.text("PLC to Gateway").chars).toBe("Sends readings via OPC UA")
    expect(tree({ elements: line, links, path: [] })).toContain("Key: Call or data flow entry")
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

  for (const look of styles)
    for (const format of formats)
      it(`keeps either order route straight in ${look.id} on ${String(format.size.w)}`, () => {
        for (const path of [
          ["Mobile app", "Orders API", "Ledger"],
          ["Web shop", "Orders API", "Orders DB"],
        ]) {
          const drawing = layersOf("architecture", look.theme, format, undefined, { path })
          const at = (name: string) => drawing.find((layer) => layer.name === name)!.box
          const [start, service, store] = path.map(at)
          expect(start!.x + start!.w).toBeLessThan(service!.x)
          expect(service!.x + service!.w).toBeLessThan(store!.x)
          const first = at(`${path[0]} to Orders API`)
          const last = at(`Orders API to ${path[2]}`)
          expect(first.h).toBeCloseTo(0)
          expect(last.h).toBeCloseTo(0)
          expect(first.y).toBeCloseTo(last.y)
        }
      })

  it("attaches the route to the symbols and keeps their captions below the line", () => {
    const drawing = layersOf("architecture", style("technical")!.theme, formats[0]!)
    const layer = (name: string) => drawing.find((layer) => layer.name === name)!
    const route = layer("Mobile app to Orders API")
    expect(route.ends).toEqual([layer("Mobile app").id, layer("Orders API").id])
    for (const name of ["Mobile app", "Orders API", "Ledger"]) {
      const tile = layer(name).box
      expect(tile.w).toEqual(tile.h)
      expect(route.box.y).toBeCloseTo(tile.y + tile.h / 2)
      expect(tile.y).toBeLessThan(route.box.y)
      expect(tile.y + tile.h).toBeGreaterThan(route.box.y)
      expect(layer(`${name} words`).box.y).toBeGreaterThan(tile.y + tile.h)
    }
    expect(route.stroke).toBeGreaterThan(0)
    expect(route.stroke).toEqual(layer("Web shop to Orders API").stroke)
    expect(route.stroke).toEqual(layer("Orders API to Orders DB").stroke)
    const active = layers({})
    expect(active.look("Mobile app").fills).toEqual([{ kind: "solid", color: { var: "text" } }])
    expect(route.chars).toBe("Places orders\nHTTPS")
    expect(layer("Orders API to Ledger").chars).toBe("Records payments\nSQL")
    expect(layer("Orders API to Orders DB").chars).toBe("Writes orders\nSQL")
    const protocol = drawn("architecture", {}).text("Orders API to Ledger").spans.at(-1)
    expect(protocol?.color).toEqual({ var: "text2" })
    expect(protocol?.font).toBeTruthy()
    expect(active.look("Mobile app icon").strokes).toEqual([{ kind: "solid", color: { var: "background" } }])
  })

  it("groups clients and stores in quiet bands and saves dashed borders for zones", () => {
    const drawing = layers({})
    for (const name of ["Clients", "Services", "Data"]) {
      expect(drawing.look(name).fills).toEqual([{ kind: "solid", color: { var: "background2" } }])
      expect(drawing.look(name).strokes ?? []).toEqual([])
      expect(drawing.look(name).stroke?.dash).not.toBe("dash")
    }
    expect(drawing.look("Web shop").fills).toEqual([])
    expect(drawing.look("Orders DB").fills).toEqual(drawing.look("Web shop").fills)
  })

  it("marks the parts on a column slide's path and draws only its links, caller to receiver, emphasised", () => {
    const drawing = layers({})
    for (const name of ["Mobile app", "Orders API", "Ledger"]) expect(drawing.lit(name)).toBe(true)
    for (const name of ["Web shop", "Orders DB"]) expect(drawing.lit(name)).toBe(false)
    for (const name of ["Mobile app to Orders API", "Orders API to Ledger"]) expect(drawing.lit(name)).toBe(true)
    for (const name of ["Web shop to Orders API", "Orders API to Orders DB"]) expect(drawing.lit(name)).toBe(false)
  })

  it("draws the path unbroken on a slide whose links skip a layer, and leaves the other links plain", () => {
    const drawing = layers({ elements: line, links: flows, path: ["Tablet", "PLC", "Gateway", "Historian"] })
    for (const name of ["Tablet", "PLC", "Gateway", "Historian"]) expect(drawing.lit(name)).toBe(true)
    expect(drawing.lit("Recipes")).toBe(false)
    for (const name of ["Tablet to PLC", "PLC to Gateway", "Gateway to Historian"]) expect(drawing.lit(name)).toBe(true)
    expect(drawing.lit("Recipes to PLC")).toBe(false)
  })

  it("draws a zoned slide's path unbroken and keys it as a network zone", () => {
    const elements = [
      { ...part("Front end", "Public subnet", "Shows orders"), icon: "globe" },
      { ...part("Orders API", "Private subnet", "Prices orders"), icon: "aws/ecs" },
      { ...part("Orders DB", "Data subnet", "Holds orders"), icon: "aws/rds" },
      { ...part("Reports", "Data subnet", "Sums orders"), icon: "aws/rds" },
    ]
    const zones = [
      { name: "Order network", icon: "aws/vpc-group" },
      { name: "Public subnet", icon: "aws/public-subnet", within: "Order network" },
      { name: "Private subnet", icon: "aws/private-subnet", within: "Order network" },
      { name: "Data subnet", icon: "aws/private-subnet", within: "Order network" },
    ]
    const links = [
      { from: "Front end", to: "Orders API", says: "Gets orders", over: "TLS" },
      { from: "Orders API", to: "Orders DB", says: "Reads orders", over: "SQL" },
      { from: "Orders API", to: "Reports", over: "SQL" },
    ]
    const drawing = layers({ elements, zones, links, path: ["Front end", "Orders API", "Orders DB"] })
    for (const name of ["Front end", "Orders API", "Orders DB"]) expect(drawing.lit(name)).toBe(true)
    expect(drawing.lit("Reports")).toBe(false)
    for (const name of ["Front end to Orders API", "Orders API to Orders DB"]) expect(drawing.lit(name)).toBe(true)
    expect(drawing.lit("Orders API to Reports")).toBe(false)
    expect(drawing.has("Key: Network zone entry")).toBe(true)
    expect(drawing.has("Key: Call or data flow entry")).toBe(true)
    expect(drawing.has("Key: Layer entry")).toBe(false)
  })

  it("keys the filled and hollow symbols and the shared arrow style", () => {
    const drawing = layers({})
    expect(drawing.lit("Key: Part on the path swatch")).toBe(true)
    expect(drawing.look("Key: Part on the path swatch")).toEqual(drawing.look("Mobile app"))
    expect(drawing.look("Key: Other part swatch")).toEqual(drawing.look("Web shop"))
    expect(drawing.look("Key: Path link swatch line")).toEqual(drawing.look("Mobile app to Orders API"))
    expect(drawing.look("Key: Layer swatch").fills).toEqual(drawing.look("Clients").fills)
    expect(drawing.look("Key: Layer swatch").stroke).toEqual(drawing.look("Clients").stroke)
    expect(drawing.look("Key: Call or data flow swatch line")).toEqual(drawing.look("Web shop to Orders API"))
    expect(drawing.has("Key: Call or data flow entry")).toBe(true)
    const single = layers({ elements: line.slice(1, 3), links: [flows[1]], path: ["PLC", "Gateway"] })
    expect(single.lit("Key: Call or data flow swatch line")).toBe(true)
    expect(single.has("Key: Other part entry")).toBe(false)
    const plain = layers({ elements: line, links: flows, path: ["Tablet", "PLC"] })
    expect(plain.has("Key: Call or data flow entry")).toBe(true)
    expect(plain.names(/protocol/)).toBe(false)
    expect(layers({ path: [] }).names(/on the path/)).toBe(false)
  })

  it("keeps the numbered steps on a poster", () => {
    const drawing = tree({ elements: line, links: flows, path: ["Tablet", "PLC", "Gateway"], size: "poster" })
    expect(drawing).toMatch(/"name":"Step/)
  })
})

it("fits the icon sample in classic notation on a Technical slide", () => {
  const chart = drawn("architecture", { notation: "classic" }, "technical")
  expect(chart.has("Key: Highlighted path entry")).toBe(true)
  expect(chart.problems()).toEqual([])
})
