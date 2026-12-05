import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { checkLayout } from "./block-tree.js"
import { block, resolvedTree } from "./blocks/index.js"
import { zoneLayout } from "./blocks/zone-layout.js"
import { lineProblems } from "./line-problems.js"
import { kitFor } from "./parts/index.js"
import { sampleOf } from "./testing/samples.js"
import { formats, variablesOf } from "./variables.js"
import { styles } from "./styles.js"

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
) {
  const kit = kitFor({ name: "zone-fixture" }, { theme, variables: variablesOf(theme, size) })
  const { child, lanes } = zoneLayout(
    {
      parts,
      zones,
      links,
      limits: { most: 4, across: 3 },
      growth: 1.5,
      routing,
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
  const visit = (nodes: readonly doom.Resolved[], origin: doom.Point): readonly Layer[] =>
    nodes.flatMap((node) => {
      const id = doom.readNodeId(node.id)
      const name = doom.propOf(id === undefined ? undefined : grown.doom.nodes.get(id), "name")
      const { box } = node
      const at = { x: box.x + origin.x, y: box.y + origin.y }
      const content = { x: at.x - (box.fit?.origin.x ?? 0), y: at.y - (box.fit?.origin.y ?? 0) }
      return [{ name, box: { ...box, ...at }, content, geometry: node.geometry }, ...visit(node.children, content)]
    })
  return { layers: visit(layers, { x: 0, y: 0 }), lanes, problems: lineProblems(grown.doom, layers) }
}

type Layer = {
  readonly name: string | undefined
  readonly box: doom.Box
  readonly content: doom.Point
  readonly geometry: doom.Resolved["geometry"]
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
      const system = layers[0]!.children[0]!
      const region = system.children[0]!
      const contents = region.children[1]!
      const [left, right] = contents.children[0]!.children
      if (left === undefined || right === undefined) throw new Error("Expected two sibling zones")
      const line = system.children[1]!
      expect(left.box.w).toBe(right.box.w)
      expect(left.box.y).toBe(right.box.y)
      const props = grown.doom.nodes.get(doom.readNodeId(line.id)!)
      expect(doom.propOf(props, "text")?.chars).toBe("Gets ID [TLS]")
      const geometry = line.geometry
      if (geometry?.kind !== "line" || geometry.label === undefined) throw new Error("Expected a label plate")
      const start = left.box.x + left.box.w + contents.box.x + region.box.x
      const end = right.box.x + contents.box.x + region.box.x
      expect(line.box.x + geometry.label.x).toBeGreaterThan(start)
      expect(line.box.x + geometry.label.x + geometry.label.w).toBeLessThan(end)
    },
  )
})
