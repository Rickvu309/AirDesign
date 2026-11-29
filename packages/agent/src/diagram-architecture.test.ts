import { blocks } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { blockScript, clean, type Drawing, near, refused, styles, wellJoined } from "./testing/diagram-drawing.js"

type Element = {
  readonly name: string
  readonly layer: string
  readonly type: string
  readonly technology: string
  readonly does: string
}
type Link = { readonly from: string; readonly to: string; readonly says: string; readonly over: string }
type System = {
  readonly elements: readonly Element[]
  readonly links: readonly Link[]
  readonly path: readonly string[]
}

const sampled = blocks().find(({ name }) => name === "architecture")!.props
const sample: System = {
  elements: sampled.elements!.default as readonly Element[],
  links: sampled.links!.default as readonly Link[],
  path: sampled.path!.default as readonly string[],
}

const part = (
  name: string,
  layer: string,
  type = "Service",
  technology = "Go",
  does = "Does its one job",
): Element => ({
  name,
  layer,
  type,
  technology,
  does,
})
const link = (from: string, to: string, says = "Sends requests", over = "HTTPS"): Link => ({ from, to, says, over })

function systemDrawn(drawing: Drawing, system: System) {
  const boxes = system.elements.map(({ name }) => drawing.named(name))
  const named = new Map(boxes.map((box) => [box.name, box]))
  const links = drawing.lines.filter((line) => !line.name.startsWith("Key"))
  wellJoined(boxes, links)
  expect(links.map((line) => `${line.from} ${line.to}`).sort()).toEqual(
    system.links.map(({ from, to }) => `${named.get(from)!.id} ${named.get(to)!.id}`).sort(),
  )
  const onPath = (from: string, to: string) =>
    system.path.some((name, at) => name === from && system.path[at + 1] === to)
  for (const { from, to, says, over } of system.links) {
    const line = links.find((each) => each.name === `${from} to ${to}`)!
    expect(line.text, line.name).toBe(`${says} [${over}]`)
    expect(line.stroke.includes("accent1"), line.name).toBe(onPath(from, to))
    const [start, end] = [line.points[0]!, line.points.at(-1)!]
    const [above, below] = [named.get(from)!.box, named.get(to)!.box]
    expect(near(start.y, above.y < below.y ? above.y + above.h : above.y), line.name).toBe(true)
    expect(near(end.y, above.y < below.y ? below.y : below.y + below.h), line.name).toBe(true)
  }
  for (const { name, type, technology, does } of system.elements) {
    const box = named.get(name)!
    expect(box.text, name).toBe(`${name}\n[${type}: ${technology}]\n${does}`)
    expect(box.stroke.includes("accent1"), name).toBe(system.path.includes(name))
  }
  const layers = [...new Set(system.elements.map(({ layer }) => layer))]
  let reached = -Infinity
  for (const layer of layers) {
    const band = drawing.framed(layer).box
    expect(band.y, layer).toBeGreaterThan(reached)
    reached = band.y + band.h
    for (const { name } of system.elements.filter((each) => each.layer === layer)) {
      const box = named.get(name)!.box
      expect(box.y >= band.y && box.y + box.h <= band.y + band.h, `${name} sits in ${layer}`).toBe(true)
    }
    expect(drawing.named(`${layer} name`).text).toBe(layer)
  }
  const key = drawing.framed("Key").box
  expect(key.y).toBeGreaterThan(reached)
  const entries = drawing.layers.filter((layer) => layer.name.startsWith("Key: ") && layer.text !== "")
  expect(entries.map((entry) => entry.text)).toEqual([
    "Call or data flow: what [how]",
    ...(system.path.length > 1 ? ["Path the title follows"] : []),
    "Layer",
  ])
}

const wide: System = {
  elements: [
    part("Web", "Clients"),
    part("iOS", "Clients"),
    part("Android", "Clients"),
    part("Orders", "Services"),
    part("Payments", "Services"),
    part("Accounts", "Services"),
    part("Orders DB", "Data", "Database", "PostgreSQL", "Holds orders"),
    part("Ledger", "Data", "Database", "PostgreSQL", "Records payments"),
    part("Users DB", "Data", "Database", "PostgreSQL", "Holds accounts"),
  ],
  links: [
    link("Web", "Orders"),
    link("iOS", "Payments"),
    link("Android", "Accounts"),
    link("Orders", "Orders DB", "Writes orders", "SQL"),
    link("Payments", "Ledger", "Writes payments", "SQL"),
    link("Accounts", "Users DB", "Reads accounts", "SQL"),
  ],
  path: ["iOS", "Payments", "Ledger"],
}

const gateway: System = {
  elements: [
    part("Web", "Clients"),
    part("Mobile", "Clients"),
    part("Partners", "Clients"),
    part("Gateway", "Edge", "Gateway", "Envoy", "Checks every token"),
    part("Orders DB", "Data", "Database", "PostgreSQL", "Holds orders"),
    part("Ledger", "Data", "Database", "PostgreSQL", "Records payments"),
    part("Search index", "Data", "Index", "OpenSearch", "Finds products"),
  ],
  links: [
    link("Web", "Gateway"),
    link("Mobile", "Gateway"),
    link("Partners", "Gateway"),
    link("Gateway", "Orders DB", "Writes orders", "SQL"),
    link("Gateway", "Ledger", "Writes payments", "SQL"),
    link("Gateway", "Search index", "Indexes products", "gRPC"),
  ],
  path: ["Mobile", "Gateway", "Ledger"],
}

const upward: System = {
  elements: [
    part("Shop", "Clients"),
    part("Orders API", "Services"),
    part("Card provider", "Partners", "External system", "Stripe", "Charges cards"),
  ],
  links: [
    link("Shop", "Orders API", "Places orders"),
    link("Card provider", "Orders API", "Confirms payments", "webhook"),
  ],
  path: [],
}

describe("the architecture block", () => {
  for (const style of styles)
    it(`draws its sample in ${style}: named layers, parts with type, technology and job, labelled arrows, a key`, async () => {
      systemDrawn(await clean(style, blockScript("architecture")), sample)
    })

  for (const style of ["consulting", "midnight"]) {
    it(`holds 3 layers of 3 parts in ${style}`, async () => {
      systemDrawn(await clean(style, blockScript("architecture", wide)), wide)
    })

    it(`fans three calls into a gateway and three out of it in ${style}, every label clear`, async () => {
      systemDrawn(await clean(style, blockScript("architecture", gateway)), gateway)
    })
  }

  it("draws a call that runs up a layer from the part that makes it", async () => {
    systemDrawn(await clean("neutral", blockScript("architecture", upward)), upward)
  })

  it("holds the smallest system: 2 layers of 1 part, one link, no path", async () => {
    const smallest: System = {
      elements: [part("App", "Clients"), part("Store", "Data", "Database", "SQLite", "Keeps notes")],
      links: [link("App", "Store", "Saves notes", "SQL")],
      path: [],
    }
    systemDrawn(await clean("neutral", blockScript("architecture", smallest)), smallest)
  })

  it("stops with a sentence the agent can act on", async () => {
    const said = async (system: Partial<System>) =>
      refused(blockScript("architecture", { ...sample, ...system } as Record<string, unknown>))
    expect(await said({ links: [...sample.links, link("Web shop", "Ledger")] })).toContain(
      "Web shop to Ledger must join neighbouring layers",
    )
    expect(await said({ links: [...sample.links, link("Orders API", "Mobile app", "Sends receipts")] })).toContain(
      "Mobile app and Orders API link both ways",
    )
    expect(await said({ links: [link("Web shop", "Orders API", "Uses")] })).toContain(
      "say what the link does in two words or more",
    )
    expect(await said({ links: [link("Web shop", "Orders API", "Places orders", "")] })).toContain(
      "name how it travels",
    )
    expect(await said({ path: ["Web shop", "Ledger"] })).toContain(
      "the path takes Web shop to Ledger, which no link joins",
    )
    expect(await said({ elements: [...sample.elements, part("Cache", "Edge")] })).toContain(
      "a system takes 2 to 3 layers, not 4",
    )
    const crowded: System = {
      elements: [
        part("Admin", "Clients"),
        part("Browser", "Clients"),
        part("Partner", "Clients"),
        part("Checkout", "Services"),
        part("Catalog", "Services"),
        part("Search", "Services"),
      ],
      links: [
        link("Browser", "Checkout"),
        link("Browser", "Catalog"),
        link("Browser", "Search"),
        link("Admin", "Catalog"),
        link("Partner", "Catalog"),
      ],
      path: [],
    }
    expect(await said(crowded)).toMatch(/collide|needs \d+ px/)
  })
})
