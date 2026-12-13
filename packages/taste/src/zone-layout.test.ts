import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { checkLayout } from "./tree/index.js"
import { block, resolvedTree } from "./catalog/index.js"
import { zoneLayout, type ZonePart } from "./families/zones/index.js"
import { lineProblems } from "./line-problems.js"
import { kitFor } from "./parts/index.js"
import { sampleOf } from "./testing/samples.js"
import { formats, variablesOf } from "./variables/index.js"
import { styles } from "./variables/index.js"
import { problemRules } from "./problem-rules.js"

const parts = [
  { name: "Client", layer: "Edge" },
  { name: "Console", layer: "Edge" },
  { name: "Monitor", layer: "Edge" },
  { name: "Gateway", layer: "Subnet" },
  { name: "Worker", layer: "Subnet" },
  { name: "Store", layer: "Data" },
].map((part) => ({ ...part, type: "Service", technology: "Go", does: "Handles requests" }))

const network = "Private workload network"

const zones = [
  { name: "Region", icon: "aws/cloud" },
  { name: network, within: "Region", icon: "aws/vpc-group" },
  { name: "Subnet", within: network, icon: "" },
  { name: "Data", within: "Region", icon: "" },
]

const links = [
  { from: "Client", to: "Gateway", over: "TLS" },
  { from: "Worker", to: "Console", over: "TCP" },
  { from: "Client", to: "Store", over: "SQL" },
]

const measure = doom.measureWith({})
const wider: doom.Measure = (text, theme, width, fit) => {
  const measured = measure(text, theme, width, fit)
  return width === null ? { ...measured, w: measured.w * 2 } : measured
}

function drawing(
  routing: "automatic" | "lanes",
  theme: doom.Theme = styles[0]!.theme,
  size = formats[0]!.size,
  measureText = measure,
  input: Partial<Parameters<typeof zoneLayout>[0]> = {},
  width?: number,
) {
  const variables = variablesOf(theme, size)
  const kit = kitFor(
    { name: "zone-fixture" },
    { theme, variables: width === undefined ? variables : { ...variables, "layout.region.body.w": width } },
  )
  const { child, lanes } = zoneLayout(
    {
      parts,
      zones,
      links,
      limits: { most: 4, across: 3 },
      growth: 1.5,
      routing,
      ...input,
      refuse: (field, note) => {
        throw new Error(`${field}: ${note}`)
      },
    },
    kit,
  )
  checkLayout(child)
  const tree = resolvedTree("zone-fixture", child, { theme, size })
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  const layers = doom.resolveSlide(grown.doom, grown.slides[0]!, measureText)
  return {
    layers: located(grown.doom, layers),
    lanes,
    problems: lineProblems(grown.doom, layers),
    layoutProblems: doom.slideLayoutProblems(grown.doom, grown.slides[0]!, layers, measureText, problemRules),
  }
}

type Layer = {
  readonly name: string | undefined
  readonly box: doom.Box
  readonly content: doom.Point
  readonly geometry: doom.Resolved["geometry"]
}

function located(deck: doom.Doom, layers: readonly doom.Resolved[]) {
  const visit = (nodes: readonly doom.Resolved[], origin: doom.Point): readonly Layer[] =>
    nodes.flatMap((node) => {
      const id = doom.readNodeId(node.id)
      const name = doom.propOf(id === undefined ? undefined : deck.nodes.get(id), "name")
      const { box } = node
      const at = { x: box.x + origin.x, y: box.y + origin.y }
      const content = { x: at.x - (box.fit?.origin.x ?? 0), y: at.y - (box.fit?.origin.y ?? 0) }
      return [{ name, box: { ...box, ...at }, content, geometry: node.geometry }, ...visit(node.children, content)]
    })
  return visit(layers, { x: 0, y: 0 })
}

function crosses(from: doom.Point, to: doom.Point, box: doom.Box) {
  if (from.x === to.x)
    return (
      box.x < from.x &&
      from.x < box.x + box.w &&
      Math.max(from.y, to.y) > box.y &&
      Math.min(from.y, to.y) < box.y + box.h
    )
  if (from.y !== to.y) throw new Error("Expected an orthogonal link")
  return (
    box.y < from.y && from.y < box.y + box.h && Math.max(from.x, to.x) > box.x && Math.min(from.x, to.x) < box.x + box.w
  )
}

function behindBox(layers: readonly Layer[]) {
  const boxOf = (name: string) => layers.find((layer) => layer.name === name)!.box
  return links.flatMap(({ from, to }) => {
    const name = `${from} to ${to}`
    const { box, geometry } = layers.find((layer) => layer.name === name)!
    if (geometry?.kind !== "line") throw new Error(`${name} has no route`)
    const points = geometry.points.map(({ x, y }) => ({ x: box.x + x, y: box.y + y }))
    return parts
      .filter(({ name }) => name !== from && name !== to)
      .filter(({ name }) => points.slice(1).some((point, index) => crosses(points[index]!, point, boxOf(name))))
      .map((part) => `${name} crosses ${part.name}`)
  })
}

describe("nested zone links", () => {
  it("reproduces a card crossing with automatic routing", () => {
    const { layers, lanes, problems } = drawing("automatic")
    expect(lanes.size).toBe(0)
    expect(behindBox(layers)).toEqual(["Client to Store crosses Gateway"])
    expect(problems.map(({ code }) => code)).toContain("line-behind-box")
  })

  it.each(formats.flatMap(({ name, size }) => styles.map(({ id, theme }) => [`${name}/${id}`, size, theme] as const)))(
    "keeps every lane in its resolved gutter on %s",
    (_, size, theme) => {
      for (const measureText of [measure, wider]) {
        const { layers, lanes, problems } = drawing("lanes", theme, size, measureText)
        expect(behindBox(layers)).toEqual([])
        expect(problems.map(({ code }) => code)).not.toContain("line-behind-box")
        const layer = (name: string) => layers.find((each) => each.name === name)!
        const { content } = layer("System")
        const outer = [layer("Edge column").box.x + layer("Edge column").box.w, layer("Region").box.x] as const
        expect(layer(network).box.w).toBe(layer("Data").box.w)
        expect(layer(network).box.y).toBe(layer("Data").box.y)
        const inner = [layer(network).box.x + layer(network).box.w, layer("Data").box.x] as const
        const top = [content.y, Math.min(layer("Edge column").box.y, layer("Region").box.y)] as const
        const occupied = new Set<number>()
        expect(lanes.size).toBe(links.length)
        for (const [name, channels] of lanes) {
          const { box, geometry } = layer(name)
          if (geometry?.kind !== "line") throw new Error(`${name} has no route`)
          expect(geometry.arrows).toEqual(["none", "triangle"])
          expect(channels).toHaveLength(name === "Client to Store" ? 3 : 1)
          channels.forEach(({ axis, at }, index) => {
            const position = content[axis] + at
            const [low, high] = axis === "y" ? top : index === 0 ? outer : inner
            expect(position).toBeGreaterThan(low)
            expect(position).toBeLessThan(high)
            expect(
              geometry.points.some((point, index, points) => {
                const next = points[index + 1] ?? point
                return (
                  position >= box[axis] + Math.min(point[axis], next[axis]) - 1e-6 &&
                  position <= box[axis] + Math.max(point[axis], next[axis]) + 1e-6
                )
              }),
              `${name} ${axis} at ${String(position)} against ${JSON.stringify({ box, points: geometry.points })}`,
            ).toBe(true)
            if (axis === "x" && index === 0) occupied.add(at)
          })
        }
        expect(occupied.size).toBe(3)
      }
    },
  )
})

describe("labelled architecture zones", () => {
  it.each(formats.flatMap(({ name, size }) => styles.map(({ id, theme }) => [`${name}/${id}`, size, theme] as const)))(
    "fits the relationship label entirely between the sibling zones on %s",
    (_, size, theme) => {
      const tree = block("architecture", sampleOf("architecture", "zoned"), { theme, size })
      const grown = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
      const layers = doom.resolveSlide(grown.doom, grown.slides[0]!, measure)
      expect(lineProblems(grown.doom, layers)).toEqual([])
      const placed = located(grown.doom, layers)
      const left = placed.find((layer) => layer.name === "Public subnet")!
      const right = placed.find((layer) => layer.name === "Private subnet")!
      const label = "Gateway to Orders API"
      const line = placed.find((layer) => layer.name === label)!
      expect(left.box.w).toBe(right.box.w)
      expect(left.box.y).toBe(right.box.y)
      const props = grown.doom.nodes.get(grown.ids[label]!)
      expect(doom.propOf(props, "text")?.chars).toBe("Forwards ID\n[HTTPS]")
      const geometry = line.geometry
      if (geometry?.kind !== "line" || geometry.label === undefined) throw new Error("Expected a label plate")
      const start = left.box.x + left.box.w
      const end = right.box.x
      expect(line.box.x + geometry.label.x).toBeGreaterThan(start)
      expect(line.box.x + geometry.label.x + geometry.label.w).toBeLessThan(end)
    },
  )
})

const service = (name: string, layer: string, zone?: string): ZonePart => ({
  name,
  layer,
  ...(zone === undefined ? {} : { zone }),
  type: "Service",
  technology: "AWS",
  does: "Serves requests",
})

const availability = {
  parts: [
    service("Load balancer", "Edge"),
    service("Web a", "Web", "Zone A"),
    service("Web monitor", "Web", "Zone A"),
    service("App a", "App", "Zone A"),
    service("Primary", "Database", "Zone A"),
    service("Web b", "Web", "Zone B"),
    service("App b", "App", "Zone B"),
    service("Standby", "Database", "Zone B"),
  ],
  zones: [
    { name: "Zone A", icon: "aws/cloud" },
    { name: "Zone B", icon: "aws/cloud" },
    { name: "Database", icon: "" },
  ],
  links: [
    { from: "Load balancer", to: "Web a", over: "TLS" },
    { from: "Load balancer", to: "Web b", over: "TLS" },
    { from: "Web a", to: "App a", over: "TLS" },
    { from: "Web b", to: "App b", over: "TLS" },
    { from: "App a", to: "Primary", over: "SQL" },
    { from: "App b", to: "Standby", over: "SQL" },
    { from: "Primary", to: "Standby", says: "Copies writes", over: "WAL" },
  ],
  neighboursOnly: true,
}

const spokes = {
  parts: [
    service("Branch A", "West", "West A"),
    service("Hub router", "Transit"),
    service("Branch C", "East", "East A"),
    service("Branch B", "West", "West B"),
    service("Branch D", "East", "East B"),
  ],
  zones: ["West A", "East A", "West B", "East B"].map((name) => ({ name, icon: "" })),
  links: [
    { from: "Branch A", to: "Hub router", over: "VPN" },
    { from: "Branch B", to: "Hub router", over: "VPN" },
    { from: "Hub router", to: "Branch C", over: "VPN" },
    { from: "Hub router", to: "Branch D", over: "VPN" },
  ],
  neighboursOnly: true,
}

const right = ({ x, w }: doom.Box) => x + w
const bottom = ({ y, h }: doom.Box) => y + h
const center = ({ y, h }: doom.Box) => y + h / 2

describe("stacked zones", () => {
  it.each([1148, 1680, 2520])("aligns availability zones in %i pixels of room", (width) => {
    const size = { ...formats[0]!.size, w: Math.max(formats[0]!.size.w, width) }
    const { layers, problems, layoutProblems } = drawing("lanes", undefined, size, measure, availability, width)
    expect(problems).toEqual([])
    expect(layoutProblems).toEqual([])
    const layer = (name: string) => layers.find((each) => each.name === name)!
    const box = (name: string) => layer(name).box
    expect(box("System").w).toBeLessThanOrEqual(width)
    expect(box("Web a").y).toBe(box("App a").y)
    expect(box("Primary").y).toBe(box("App a").y)
    expect(box("Web b").y).toBe(box("App b").y)
    expect(box("Standby").y).toBe(box("App b").y)
    expect(box("Web monitor").y).toBeGreaterThan(bottom(box("Web a")))
    expect(bottom(box("Web monitor"))).toBeLessThan(bottom(box("Zone A")))
    expect(box("Database").y).toBeLessThan(box("Zone A").y)
    const inset = doom.numberVariable(variablesOf(styles[0]!.theme, size), "part.boundary.zone.inset")
    const database = box("Database")
    for (const name of ["Zone A", "Zone B"]) {
      const band = box(name)
      expect(right(band) - right(database)).toBeGreaterThanOrEqual(inset)
      expect(Math.abs(band.x - database.x)).toBeGreaterThanOrEqual(inset)
      expect(band.y - database.y).toBeGreaterThanOrEqual(inset)
    }
    expect(bottom(box("Zone B")) - bottom(database)).toBeGreaterThanOrEqual(inset)
    expect(center(box("Load balancer"))).toBeCloseTo((box("Zone A").y + bottom(box("Zone B"))) / 2)
    const link = layer("Primary to Standby")
    expect(link.geometry).toMatchObject({ kind: "line", route: "straight" })
    if (link.geometry?.kind !== "line") throw new Error("Expected a replication line")
    expect(link.geometry.points).toHaveLength(2)
    expect(link.geometry.points[0]!.x).toBeCloseTo(link.geometry.points[1]!.x)
    const label = box("Primary to Standby label")
    expect(label.x).toBeGreaterThan(link.box.x + link.geometry.points[0]!.x)
    expect(label.y).toBeGreaterThanOrEqual(bottom(box("Zone A")))
    expect(bottom(label)).toBeLessThanOrEqual(box("Zone B").y)
  })

  it.each([1144, 1680, 2520])("centres the hub between two independent stacks in %i pixels of room", (width) => {
    const size = { ...formats[0]!.size, w: Math.max(formats[0]!.size.w, width) }
    const { layers, problems, layoutProblems } = drawing("lanes", undefined, size, measure, spokes, width)
    expect(problems).toEqual([])
    expect(layoutProblems).toEqual([])
    const box = (name: string) => layers.find((each) => each.name === name)!.box
    expect(box("Branch A").y).toBe(box("Branch C").y)
    expect(box("Branch B").y).toBe(box("Branch D").y)
    expect(box("West B").y).toBeGreaterThan(bottom(box("West A")))
    expect(box("East B").y).toBeGreaterThan(bottom(box("East A")))
    expect(center(box("Hub router"))).toBeCloseTo((box("West A").y + bottom(box("West B"))) / 2)
  })

  it.each(
    styles.flatMap(({ id, theme }) => formats.map(({ name, size }) => [`${id} / ${name}`, theme, size] as const)),
  )("keeps fan-out lanes and labels a zone inset clear of band frames in %s", (_, theme, size) => {
    const input = {
      ...availability,
      links: availability.links.map((link) => (link.over === "TLS" ? { ...link, over: "HTTPS" } : link)),
    }
    const { layers, problems, layoutProblems } = drawing("lanes", theme, size, measure, input)
    expect(problems).toEqual([])
    expect(layoutProblems).toEqual([])
    const box = (name: string) => layers.find((each) => each.name === name)!.box
    const inset = doom.numberVariable(variablesOf(theme, size), "part.boundary.zone.inset")
    const bands = ["Zone A", "Zone B"].map(box)
    const clearance = (plate: doom.Box, band: doom.Box) => {
      const outside = Math.max(
        band.x - right(plate),
        plate.x - right(band),
        band.y - bottom(plate),
        plate.y - bottom(band),
      )
      const inside = Math.min(
        plate.x - band.x,
        right(band) - right(plate),
        plate.y - band.y,
        bottom(band) - bottom(plate),
      )
      return Math.max(outside, inside)
    }
    for (const to of ["Web a", "Web b"]) {
      const line = layers.find((each) => each.name === `Load balancer to ${to}`)!
      if (line.geometry?.kind !== "line" || line.geometry.label === undefined) throw new Error(`${to} has no label`)
      const points = line.geometry.points.map(({ x, y }) => ({ x: line.box.x + x, y: line.box.y + y }))
      const lanes = points.slice(1).flatMap((point, index) => (point.x === points[index]!.x ? [point.x] : []))
      const { label } = line.geometry
      const plate = { x: line.box.x + label.x, y: line.box.y + label.y, w: label.w, h: label.h } as doom.Box
      for (const band of bands) {
        for (const lane of lanes)
          for (const edge of [band.x, right(band)])
            expect(Math.abs(lane - edge), `${to} lane at ${String(lane)}`).toBeGreaterThanOrEqual(inset)
        expect(clearance(plate, band), `${to} label against a band frame`).toBeGreaterThanOrEqual(inset)
      }
    }
  })

  it("allows a band inside a column zone that holds every crossed column", () => {
    const within = "Region"
    const input = {
      ...availability,
      zones: [
        { name: "Region", icon: "" },
        ...["Edge", "Web", "App", "Database"].map((name) => ({ name, within, icon: "" })),
        ...availability.zones.slice(0, 2).map((zone) => ({ ...zone, within })),
      ],
    }
    const { layers, problems, layoutProblems } = drawing("lanes", undefined, undefined, measure, input)
    expect(problems).toEqual([])
    expect(layoutProblems).toEqual([])
    const box = (name: string) => layers.find((each) => each.name === name)!.box
    const inset = doom.numberVariable(variablesOf(styles[0]!.theme, formats[0]!.size), "part.boundary.zone.inset")
    const region = box("Region")
    for (const name of ["Zone A", "Zone B"]) {
      const band = box(name)
      expect(band.x - region.x).toBeGreaterThanOrEqual(inset)
      expect(right(region) - right(band)).toBeGreaterThanOrEqual(inset)
      expect(box("Web").x - band.x).toBeGreaterThanOrEqual(inset)
      expect(right(band) - right(box("Database"))).toBeGreaterThanOrEqual(inset)
      expect(band.y - region.y).toBeGreaterThanOrEqual(inset)
      expect(bottom(region) - bottom(band)).toBeGreaterThanOrEqual(inset)
    }
  })

  it("centres a single band against a taller unbanded column", () => {
    const input = {
      parts: [
        service("First", "Loose"),
        service("Second", "Loose"),
        service("Third", "Loose"),
        service("Alone", "Banded", "Band"),
      ],
      zones: [{ name: "Band", icon: "" }],
      links: [],
    }
    const { layers, problems, layoutProblems } = drawing("lanes", undefined, undefined, measure, input)
    expect(problems).toEqual([])
    expect(layoutProblems).toEqual([])
    const box = (name: string) => layers.find((each) => each.name === name)!.box
    expect(center(box("Band"))).toBeCloseTo((box("First").y + bottom(box("Third"))) / 2)
  })

  it("refuses a band parent that holds only part of its range", () => {
    const input = {
      ...availability,
      zones: availability.zones.map((zone) => (zone.name === "Zone A" ? { ...zone, within: "Database" } : zone)),
    }
    expect(() => drawing("lanes", undefined, undefined, measure, input)).toThrow(
      /Zone A.*Database.*hold all its columns/,
    )
  })

  it("draws a straight upward link between adjacent cards without bands", () => {
    const input = { zones: [], links: [{ from: "Console", to: "Client", says: "Opens view", over: "TLS" }] }
    const { layers, problems, layoutProblems } = drawing("automatic", undefined, undefined, measure, input)
    expect(problems).toEqual([])
    expect(layoutProblems).toEqual([])
    const route = layers.find(({ name }) => name === "Console to Client")?.geometry
    if (route?.kind !== "line") throw new Error("Expected a stacked link")
    expect(route.route).toBe("straight")
    expect(route.points[0]!.y).toBeGreaterThan(route.points.at(-1)!.y)
  })

  it("refuses a band that skips a column", () => {
    const input = {
      ...availability,
      parts: availability.parts.map((part) => (part.name === "App a" ? { ...part, zone: "" } : part)),
    }
    expect(() => drawing("lanes", undefined, undefined, measure, input)).toThrow(/Zone A.*contiguous/)
  })

  it("refuses bands that overlap across different column ranges", () => {
    const input = {
      ...availability,
      parts: availability.parts.map((part) => (part.name === "Web b" ? { ...part, zone: "" } : part)),
    }
    expect(() => drawing("lanes", undefined, undefined, measure, input)).toThrow(/Zone A.*Zone B.*same columns/)
  })

  it("refuses a same-column link when another card sits between the endpoints", () => {
    const input = { links: [{ from: "Client", to: "Monitor", over: "TLS" }] }
    expect(() => drawing("lanes", undefined, undefined, measure, input)).toThrow(
      /share a layer with a part between them/,
    )
  })
})
