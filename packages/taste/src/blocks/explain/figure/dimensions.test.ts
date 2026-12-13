import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block } from "../../../catalog/index.js"
import { deck, laidBlock } from "../../../testing/laid-block.js"

type Node = { readonly name?: string; readonly props?: unknown; readonly children?: readonly Node[] }
const flat = (node: Node): readonly Node[] => [node, ...(node.children ?? []).flatMap(flat)]

const flange = {
  camera: { azimuth: 30, elevation: 30 },
  parts: [
    { name: "Flange", material: "Steel", shape: { kind: "cylinder", radius: 40, bore: 12, height: 10, segments: 48 } },
    {
      name: "Hub",
      material: "Steel",
      shape: { kind: "cylinder", radius: 18, height: 20, segments: 48 },
      at: [0, 0, 10],
    },
  ],
  studio: {
    materials: [{ name: "Steel", finish: "steel" }],
    dimensions: [
      {
        from: { on: "Flange", at: [-40, 0, 0] },
        to: { on: "Flange", at: [40, 0, 0] },
        value: 80,
        unit: "mm",
        symbol: "diameter",
      },
      {
        vertex: { on: "Hub", at: [0, 0, 10] },
        from: { on: "Hub", at: [18, 0, 10] },
        to: { on: "Hub", at: [0, 18, 10] },
        value: 90,
      },
    ],
  },
}

describe("a dimensioned studio figure", () => {
  it(
    "draws each dimension as slide lines with arrowheads and an editable label inside the figure",
    { timeout: 60_000 },
    () => {
      const laid = laidBlock("figure", flange as never)
      expect(laid.problems.filter((problem) => (problem as { code: string }).code !== "line-behind-box")).toEqual([])
      const figure = laid.boxes.get("Figure")!
      for (const name of ["Dimension: 1 Ø80 mm", "Dimension: 2 90°"]) {
        expect(laid.names).toContain(name)
        const label = laid.boxes.get(name)!
        expect(label.x).toBeGreaterThanOrEqual(figure.x)
        expect(label.x + label.w).toBeLessThanOrEqual(figure.x + figure.w)
        expect(label.y).toBeGreaterThanOrEqual(figure.y)
        expect(label.y + label.h).toBeLessThanOrEqual(figure.y + figure.h)
      }
      const nodes = flat(block("figure", flange, deck) as Node)
      expect(JSON.stringify(nodes.filter(({ name }) => name?.startsWith("Dimension: ")))).toMatch(/Ø80 mm.*90°/)
      const ids = new Proxy({}, { get: (_, key) => doom.nodeId(`${String(key).length}:1`) })
      const arrows = nodes
        .filter(({ name }) => name?.startsWith("Dimension line: ") && !name.endsWith("halo"))
        .map(({ props }) => (typeof props === "function" ? props(ids) : props) as { geometry?: { arrows?: unknown } })
        .flatMap(({ geometry }) => (geometry?.arrows === undefined ? [] : [geometry.arrows]))
      expect(arrows).toContainEqual(["triangle", "triangle"])
      expect(arrows).toContainEqual(["none", "triangle"])
      expect(nodes.some(({ name }) => name === "Dimension arc: 2 90°")).toBe(true)
    },
  )

  it(
    "keeps every label wholly on or off the model as a person turns the figure all the way round",
    { timeout: 120_000 },
    () => {
      const thick = {
        from: { on: "Flange", at: [40, 0, -5] },
        to: { on: "Flange", at: [40, 0, 5] },
        value: 10,
        unit: "mm",
      }
      for (let azimuth = 0; azimuth < 360; azimuth += 60) {
        const scene = {
          ...flange,
          camera: { azimuth, elevation: 38 },
          studio: { ...flange.studio, dimensions: [...flange.studio.dimensions, thick] },
        }
        expect(() => block("figure", scene, deck), `azimuth ${String(azimuth)}`).not.toThrow()
      }
    },
  )
})
