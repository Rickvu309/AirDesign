import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { layersOf } from "../../../testing/layers.js"
import { block, formats, style, styles } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"
import { notedDraw } from "../../../testing/noted-draw.js"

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
          (paint.color.var === "accent1" || paint.color.var === "accent2"),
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
    expect(drawing).not.toContain("Key:")
    expect(drawing).not.toContain("protocol")
  })

  it("keeps the protocol alongside the action without adding brackets", () => {
    const links = flows.map((link, at) => (at === 1 ? { ...link, over: "OPC UA" } : link))
    const chart = drawn("architecture", { elements: line, links, path: [] })
    expect(chart.problems()).toEqual([])
    expect(chart.text("PLC to Gateway").chars).toBe("Sends readings via OPC UA")
    expect(tree({ elements: line, links, path: [] })).not.toContain("Key:")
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
      it(`converges either order route through the centred hub in ${look.id} on ${String(format.size.w)}`, () => {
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
          expect(first.y).toBeCloseTo(last.y)
          expect(first.h).toBeCloseTo(last.h)
          expect(first.h).toBeGreaterThan(0)
          const middle = service!.y + service!.h / 2
          expect(Math.abs(start!.y + start!.h / 2 - middle)).toBeGreaterThan(service!.h / 4)
          expect(start!.y + start!.h / 2).toBeCloseTo(store!.y + store!.h / 2)
        }
      })

  it("attaches the route to the symbols and keeps their captions below the line", () => {
    const drawing = layersOf("architecture", style("technical")!.theme, formats[0]!)
    const layer = (name: string) => drawing.find((layer) => layer.name === name)!
    const route = layer("Mobile app to Orders API")
    expect(route.ends).toEqual([layer("Mobile app").id, layer("Orders API").id])
    expect(route.box.y).toBeCloseTo(layer("Mobile app").box.y + layer("Mobile app").box.h / 2)
    expect(layer("Orders API").box.w).toBeGreaterThan(layer("Mobile app").box.w)
    for (const name of ["Mobile app", "Orders API", "Ledger"]) {
      const tile = layer(name).box
      expect(tile.w).toEqual(tile.h)
      expect(layer(`${name} words`).box.y).toBeGreaterThanOrEqual(tile.y + tile.h)
      expect(layer(`${name} name`).box.y).toBeGreaterThan(tile.y + tile.h)
    }
    expect(route.stroke).toBeGreaterThan(0)
    expect(layer("Web shop to Orders API").stroke).toBeLessThan(route.stroke!)
    expect(layer("Web shop to Orders API").stroke).toEqual(layer("Orders API to Orders DB").stroke)
    const active = layers({})
    expect(active.look("Mobile app").fills).toEqual([{ kind: "solid", color: { var: "text" } }])
    expect(route.chars).toBe("Places orders\nHTTPS")
    expect(layer("Orders API to Ledger").chars).toBe("Records payments\nSQL")
    expect(layer("Orders API to Orders DB").chars).toBe("Writes orders\nSQL")
    const protocol = drawn("architecture", {}).text("Orders API to Ledger").spans.at(-1)
    expect(protocol?.color).toEqual({ var: "text2" })
    expect(protocol?.font).toBeUndefined()
    expect(active.look("Mobile app icon").strokes).toEqual([{ kind: "solid", color: { var: "background" } }])
  })

  it("groups clients and stores in tabbed fields, leaves a lone part unframed and draws no dashed border", () => {
    const drawing = layers({})
    for (const name of ["Clients", "Data"]) {
      for (const piece of [`${name} tab`, name]) {
        expect(drawing.look(piece).fills).toEqual([{ kind: "solid", color: { var: "background2" } }])
        expect(drawing.look(piece).strokes ?? []).toEqual([])
      }
      expect(drawing.has(`${name} name`)).toBe(true)
    }
    expect(drawing.look("Services").fills ?? []).toEqual([])
    expect(drawing.has("Services tab")).toBe(false)
    expect(drawing.look("Web shop").fills).toEqual([{ kind: "solid", color: { var: "background" } }])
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

  it("draws a zoned slide's path unbroken with no key", () => {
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
    expect(drawing.names(/"Key/)).toBe(false)
  })

  it("explains its marks in place on the visual notation and keeps the key in classic", () => {
    for (const props of [{}, { elements: line, links: flows, path: ["Tablet", "PLC"] }, { path: [] }])
      expect(layers(props).names(/"Key/)).toBe(false)
    expect(layers({ notation: "classic" }).names(/"Key/)).toBe(true)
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

const drawnDown = (layers: readonly number[], size: string, says = "Sends work") => {
  const name = (layer: number, at: number) => `Part ${String(layer + 1)}${String(at + 1)}`
  return {
    size,
    path: [],
    elements: layers.flatMap((count, layer) =>
      Array.from({ length: count }, (_, at) => ({
        name: name(layer, at),
        layer: `Layer ${String(layer + 1)}`,
        type: "Service",
        technology: "Go",
        does: "Does work",
      })),
    ),
    links: layers.slice(1).flatMap((count, layer) =>
      Array.from({ length: count }, (_, at) => ({
        from: name(layer, Math.min(at, layers[layer]! - 1)),
        to: name(layer + 1, at),
        says,
        over: "HTTPS",
      })),
    ),
  }
}

it("notes more layers, parts and shorter words than read well, and draws what fits", () => {
  expect(notedDraw("architecture", {}).notes).toEqual([])
  for (const [props, said] of [
    [drawnDown([1, 1, 1, 1, 1], "slide"), "5 layers are more than the 3"],
    [{ ...drawnDown([1, 4], "slide"), notation: "classic" }, "more than the 3 parts a layer"],
    [drawnDown([1, 1, 1], "slide", "Sends"), "two words or more"],
  ] as const) {
    const drawn = notedDraw("architecture", props)
    expect(drawn).toMatchObject({ refused: undefined, problems: [] })
    expect(drawn.notes[0]!.note).toContain(said)
  }
  const poster = notedDraw("architecture", drawnDown([5, 5, 5, 5, 5], "poster"))
  expect(poster.notes[0]!.note).toContain("25 parts are more than the 20 a poster")
  expect(poster.refused).toMatch(/no two-bend gutter route/)
})
