import { blocks, formats, newDeckTheme, variablesOf } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { hubDrawn } from "./testing/architecture-hub-drawing.js"
import {
  blockScript,
  clean,
  type Drawing,
  near,
  overlaps,
  type Rect,
  refused,
  segments,
  styles,
  wellJoined,
} from "./testing/diagram-drawing.js"

type Element = {
  readonly name: string
  readonly layer: string
  readonly type: string
  readonly technology: string
  readonly does: string
  readonly icon?: string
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

function classicDrawn(drawing: Drawing, system: System, columns = true) {
  const boxes = system.elements.map(({ name, icon }) => {
    if (!icon) return drawing.named(name)
    const frame = drawing.framed(name)
    const words = drawing.named(`${name} words`)
    const mark = drawing.named(`${name} icon`)
    expect(inside(mark.box, frame.box)).toBe(true)
    expect(mark.box.y + mark.box.h).toBeLessThanOrEqual(words.box.y)
    return { ...words, ...frame, name }
  })
  const named = new Map(boxes.map((box) => [box.name, box]))
  const links = drawing.lines.filter((line) => !line.name.startsWith("Key"))
  wellJoined(boxes, links)
  expect(links.map((line) => `${line.from} ${line.to}`).sort()).toEqual(
    system.links.map(({ from, to }) => `${named.get(from)!.id} ${named.get(to)!.id}`).sort(),
  )
  for (const { from, to, says, over } of system.links) {
    const line = links.find((each) => each.name === `${from} to ${to}`)!
    expect(line.text, line.name).toBe(columns ? `${says}\n${over}` : `${says} via ${over}`)
    const onPath = system.path.some((step, at) => step === from && system.path[at + 1] === to)
    expect(line.stroke.includes("accent2"), line.name).toBe(onPath)
    const [start, end] = [line.points[0]!, line.points.at(-1)!]
    const [above, below] = [named.get(from)!.box, named.get(to)!.box]
    if (columns) {
      expect(near(start.x, above.x < below.x ? above.x + above.w : above.x), line.name).toBe(true)
      expect(near(end.x, above.x < below.x ? below.x : below.x + below.w), line.name).toBe(true)
      if (onPath)
        expect(
          line.points.every(({ y }) => near(y, start.y)),
          line.name,
        ).toBe(true)
    } else {
      expect(near(start.y, above.y < below.y ? above.y + above.h : above.y), line.name).toBe(true)
      expect(near(end.y, above.y < below.y ? below.y : below.y + below.h), line.name).toBe(true)
    }
  }
  for (const { name, type, technology, does } of system.elements) {
    const box = named.get(name)!
    expect(box.text, name).toBe(`${name}\n${does}\n${type}, ${technology}`)
    const onPath = box.fill.includes("text") || box.stroke.includes("accent2")
    expect(onPath, name).toBe(system.path.includes(name))
  }
  const layers = [...new Set(system.elements.map(({ layer }) => layer))]
  let reached = -Infinity
  for (const layer of layers) {
    const band = drawing.framed(layer).box
    expect(columns ? band.x : band.y, layer).toBeGreaterThan(reached)
    reached = columns ? band.x + band.w : band.y + band.h
    for (const { name } of system.elements.filter((each) => each.layer === layer)) {
      const box = named.get(name)!.box
      expect(box.y >= band.y && box.y + box.h <= band.y + band.h, `${name} sits in ${layer}`).toBe(true)
    }
    expect(drawing.named(`${layer} name`).text).toBe(layer)
  }
  const key = drawing.framed("Key").box
  expect(key.y).toBeGreaterThan(Math.max(...boxes.map(({ box }) => box.y + box.h)))
  const entries = drawing.layers.filter((layer) => layer.name.startsWith("Key: ") && layer.text !== "")
  expect(entries.map((entry) => entry.text)).toEqual([
    "Call or data flow",
    ...(system.path.length ? ["Part on the path"] : []),
    ...(system.path.length < system.elements.length ? [system.path.length ? "Other part" : "Part"] : []),
    ...(system.path.length > 1 ? ["Path link"] : []),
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

const bodyH = Number(variablesOf(newDeckTheme, formats[0]!.size)["layout.region.body.h"])

describe("the architecture block", () => {
  for (const style of styles)
    it(`draws its sample in ${style}: named layers, parts with type, technology and job, labelled arrows, a key`, async () => {
      hubDrawn(await clean(style, blockScript("architecture")), sample)
    })

  for (const style of ["consulting", "midnight"]) {
    it(`holds 3 layers of 3 parts in ${style}`, async () => {
      hubDrawn(await clean(style, blockScript("architecture", wide)), wide)
    })

    it(`fans three calls into a gateway and three out of it in ${style}, every label clear`, async () => {
      hubDrawn(await clean(style, blockScript("architecture", gateway)), gateway)
    })
  }

  it("draws a call that runs back a layer from the part that makes it", async () => {
    classicDrawn(await clean("neutral", blockScript("architecture", upward)), upward, false)
  })

  it("holds the smallest system: 2 layers of 1 part, one link, no path", async () => {
    const smallest: System = {
      elements: [part("App", "Clients"), part("Store", "Data", "Database", "SQLite", "Keeps notes")],
      links: [link("App", "Store", "Saves notes", "SQL")],
      path: [],
    }
    hubDrawn(await clean("neutral", blockScript("architecture", smallest)), smallest)
  })

  it("stops with a sentence the agent can act on", async () => {
    const said = async (system: Partial<System>) =>
      refused(blockScript("architecture", { ...sample, ...system, size: "slide" }))
    expect(await said({ links: [...sample.links, link("Web shop", "Ledger")] })).toContain(
      "would touch and read as one line",
    )
    expect(await said({ links: [...sample.links, link("Orders API", "Mobile app", "Sends receipts")] })).toContain(
      "Mobile app and Orders API link both ways",
    )
    expect(await said({ links: [link("Web shop", "Orders API", "Uses")] })).toContain(
      "say what the link does in two words or more",
    )
    expect(await said({ links: [{ from: "Web shop", to: "Orders API", over: "HTTPS" } as Link] })).toContain(
      "say what the link does in two words or more",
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
    expect(await said(crowded)).toContain("would touch and read as one line")
  })
})

type Zoned = Omit<System, "links"> & {
  readonly links: readonly (Omit<Link, "says"> & { readonly says?: string })[]
  readonly elements: readonly (Element & { readonly icon: string })[]
  readonly zones: readonly { readonly name: string; readonly icon: string; readonly within?: string }[]
}

const served = (name: string, layer: string, icon: string, technology = "Go"): Element & { icon: string } => ({
  ...part(name, layer, "Service", technology, "Does its job"),
  icon,
})

const cloud: Zoned = {
  elements: [
    served("Shoppers", "Internet", "users", "Browser"),
    served("Load balancer", "Public subnet", "aws/elb", "Elastic Load Balancing"),
    served("Orders", "Private subnet", "aws/lambda", "Lambda"),
    served("Payments", "Private subnet", "aws/lambda", "Lambda"),
    served("Orders DB", "Data subnet", "aws/aurora", "Aurora"),
  ],
  links: [
    { from: "Shoppers", to: "Load balancer", over: "HTTPS" },
    { from: "Load balancer", to: "Orders", over: "HTTP" },
    { from: "Load balancer", to: "Payments", over: "HTTP" },
    { from: "Orders", to: "Orders DB", over: "SQL" },
  ],
  path: [],
  zones: [
    { name: "AWS Cloud", icon: "aws/cloud" },
    { name: "VPC", icon: "aws/vpc-group", within: "AWS Cloud" },
    { name: "Public subnet", icon: "aws/public-subnet", within: "VPC" },
    { name: "Private subnet", icon: "aws/private-subnet", within: "VPC" },
    { name: "Data subnet", icon: "aws/private-subnet", within: "VPC" },
  ],
}

const inside = (inner: Rect, outer: Rect) =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.w <= outer.x + outer.w &&
  inner.y + inner.h <= outer.y + outer.h

function zonesDrawn(drawing: Drawing, system: Zoned) {
  const cards = new Map(system.elements.map(({ name }) => [name, drawing.framed(name)]))
  for (const { name, layer, icon } of system.elements) {
    const card = cards.get(name)!
    expect(inside(drawing.named(`${name} icon`).box, card.box), `${name} holds its icon`).toBe(true)
    expect(drawing.layers.find((each) => each.name === `${name} icon`)!.stroke === "", icon).toBe(icon.includes("/"))
    const zone = system.zones.find((each) => each.name === layer)
    if (zone !== undefined)
      expect(inside(card.box, drawing.framed(zone.name).box), `${name} sits in ${layer}`).toBe(true)
  }
  for (const { name, within } of system.zones) {
    if (within !== undefined) expect(inside(drawing.framed(name).box, drawing.framed(within).box), name).toBe(true)
    expect(drawing.named(`${name} name`).text).toBe(name)
  }
  const insets = new Set(
    system.elements.map(({ name }) => Math.round(drawing.named(`${name} icon`).box.y - cards.get(name)!.box.y)),
  )
  expect([...insets], "every icon sits the same inset below its card's top").toHaveLength(1)
  const ids = new Map([...cards].map(([name, { id }]) => [id, name]))
  for (const { from, to, over } of system.links) {
    const line = drawing.lines.find((each) => each.name === `${from} to ${to}`)!
    expect(line.text.replaceAll("\n", " "), line.name).toBe(over)
    expect([ids.get(line.from), ids.get(line.to)]).toEqual([from, to])
    for (const [name, card] of cards)
      if (name !== from && name !== to)
        for (const [a, b] of segments(line.points))
          expect(
            overlaps(
              {
                x: Math.min(a.x, b.x),
                y: Math.min(a.y, b.y),
                w: Math.abs(a.x - b.x) || 0.01,
                h: Math.abs(a.y - b.y) || 0.01,
              },
              card.box,
            ),
            `${line.name} passes behind ${name}`,
          ).toBe(false)
  }
}

describe("the architecture block with zones", () => {
  for (const style of ["technical", "midnight", "neutral"])
    it(`nests service cards three zones deep in ${style}, each link labelled with its protocol and behind no card`, async () => {
      const drawing = await clean(style, blockScript("architecture", cloud))
      zonesDrawn(drawing, cloud)
      const across = drawing.lines.find((each) => each.name === "Shoppers to Load balancer")!
      expect(new Set(across.points.map(({ y }) => Math.round(y))).size, "cards at every depth line up").toBe(1)
    })

  it("centres its drawing in the body and widens its cards and gaps into the room", async () => {
    const centred = (drawing: Drawing) => {
      const { ink, size } = drawing
      expect(Math.abs(ink.x + ink.w / 2 - size.w / 2), "centred across").toBeLessThanOrEqual(2)
      expect(Math.abs(ink.y + ink.h / 2 - size.h / 2), "centred down").toBeLessThanOrEqual(2)
    }
    const wide = await clean("technical", blockScript("architecture", cloud))
    expect(wide.size).toEqual({ w: 1680, h: bodyH })
    centred(wide)
    expect(wide.ink.w / wide.size.w, "uses the body's width").toBeGreaterThanOrEqual(0.9)
    const small: Zoned = {
      elements: [cloud.elements[0]!, cloud.elements[2]!],
      links: [{ from: "Shoppers", to: "Orders", over: "HTTPS" }],
      path: [],
      zones: [{ name: "Private subnet", icon: "aws/private-subnet" }],
    }
    const narrow = await clean("technical", blockScript("architecture", small))
    centred(narrow)
    expect(narrow.framed("Orders component").box.w, "a card grows past its least width").toBeGreaterThan(248)
    const lead = [
      `const slide = "<slide id>"`,
      `const v = variables({})`,
      `insert({ parent: slide, kind: "text", textStyle: "body", text: "Orders reach Lambda through one load balancer.", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"], w: v["layout.region.body.w"], h: 120 } })`,
      `insert({ kind: "block", block: "architecture", parent: slide, ...${JSON.stringify(small)} })`,
    ].join("\n")
    const under = await clean("technical", lead)
    expect(under.size.h, "takes the free area under the lead").toBeLessThan(bodyH)
    centred(under)
  })

  it("lays out without zones exactly as before when zones are empty", async () => {
    hubDrawn(await clean("neutral", blockScript("architecture", { ...sample, zones: [] })), sample)
  })

  it("stops with a sentence the agent can act on", async () => {
    const said = async (zones: Zoned["zones"], elements: Zoned["elements"] = cloud.elements) =>
      refused(blockScript("architecture", { ...cloud, elements, zones, size: "slide" }))
    const [outer, vpc, ...subnets] = cloud.zones
    expect(await said([outer!, { ...vpc!, within: "Region" }, ...subnets])).toContain(
      "VPC sits within Region, which is no zone",
    )
    expect(await said([{ ...outer!, within: "VPC" }, vpc!, ...subnets])).toContain("sits within itself")
    expect(await said([...cloud.zones, { name: "Region", icon: "aws/region" }])).toContain("Region holds no layer")
    expect(await said([...cloud.zones, { name: "Orders", icon: "aws/lambda" }])).toContain(
      'Orders\\" names a part and a zone',
    )
    expect(await said([outer!, vpc!, subnets[0]!, { ...subnets[1]!, within: "" }, subnets[2]!])).toContain(
      "AWS Cloud holds Public subnet and Data subnet but not Private subnet, which runs between them: place Private subnet in AWS Cloud too",
    )
    expect(await said(cloud.zones, [...cloud.elements, served("Queue", "Queue subnet", "aws/sqs")])).toContain(
      "a system takes 2 to 4 layers, not 5",
    )
    expect(
      await said([...cloud.zones.slice(0, 2), { ...cloud.zones[2]!, icon: "aws/nope" }, ...cloud.zones.slice(3)]),
    ).toContain("aws/nope is not an icon AirDesign holds")
    const stacked = {
      ...cloud,
      elements: [...cloud.elements, served("Refunds", "Private subnet", "aws/lambda", "Lambda")],
      links: [...cloud.links, { from: "Load balancer", to: "Refunds", over: "HTTP" }],
    }
    expect(await refused(blockScript("architecture", stacked))).toMatch(
      new RegExp(
        `need \\d+ px of height and it holds ${String(bodyH)} px\\. Over by \\d+ px\\..* Use shorter text or fewer items\\. Let fewer links leave or reach one part, or split the system over two slides`,
      ),
    )
    const oneWord = { ...cloud, links: [{ ...cloud.links[0]!, says: "Sends" }, ...cloud.links.slice(1)] }
    expect(await refused(blockScript("architecture", oneWord))).toContain(
      "Shoppers to Load balancer: say what the link does in two words or more",
    )
  })
})
