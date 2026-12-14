import { describe, expect, it } from "vitest"
import { scriptOf } from "../manga/index.js"
import { nodesOf } from "./layers.js"
import { inkBackdrop } from "./scene.js"

const lines = [2.4, 1.5, 1, 0.6]
const spot = "#".concat("000000")
const rain = { name: "rain", ...scriptOf("rain") }
const gate = { name: "gate", ...scriptOf("gate") }
const props = {
  setting: "forest" as const,
  camera: {},
  time: "day" as const,
  light: 210,
  objects: [],
}

describe("colour scripts on a backdrop", () => {
  it("leaves the ink drawing free of script colour", () => {
    const layers = inkBackdrop(props, 600, 900, lines)
    expect(layers.some((layer) => layer.color !== undefined || layer.gradient !== undefined)).toBe(false)
    expect(layers.some((layer) => layer.name === "Rain" || layer.name === "Gate")).toBe(false)
  })

  it("paints a sky gradient, drops the fine lines, and lays rain, fog, bokeh and a vignette", () => {
    const ink = inkBackdrop(props, 600, 900, lines)
    const layers = inkBackdrop({ ...props, script: rain }, 600, 900, lines)
    expect(layers[0]).toMatchObject({ name: "Sky", gradient: [rain.skyTop, rain.skyBottom] })
    expect(layers.filter((layer) => layer.weight !== undefined).length).toBeLessThan(
      ink.filter((layer) => layer.weight !== undefined).length,
    )
    expect(layers.some((layer) => layer.name === "Rain" && layer.color === rain.rim)).toBe(true)
    expect(layers.some((layer) => layer.name === "Fog")).toBe(true)
    expect(layers.some((layer) => layer.name.startsWith("Bokeh"))).toBe(true)
    expect(layers.some((layer) => layer.name.startsWith("Vignette"))).toBe(true)
    expect(
      layers
        .filter((layer) => layer.weight !== undefined && layer.fill === undefined)
        .every((layer) => layer.color === spot || layer.name.startsWith("Rain")),
    ).toBe(true)
    const nodes = nodesOf(layers, 600, 900)
    expect(nodes.find((node) => node.name === "Sky")?.props).toMatchObject({
      fills: [
        {
          kind: "gradient",
          angle: 90,
          stops: [
            { at: 0, color: rain.skyTop },
            { at: 1, color: rain.skyBottom },
          ],
        },
      ],
    })
    const shaped = layers.find(
      (layer) => layer.weight !== undefined && layer.fill !== undefined && layer.color !== undefined,
    )
    const shapedNode =
      shaped === undefined
        ? undefined
        : nodes.find((node) => node.name === shaped.name || node.name.startsWith(`${shaped.name} `))
    if (shapedNode !== undefined) expect(shapedNode.props?.strokes?.[0]).toMatchObject({ color: spot })
    expect(new Set(nodes.map((node) => node.name)).size).toBe(nodes.length)
    expect(layers.some((layer) => layer.fill === "ink" && /outline|needles|bark|leaflet/i.test(layer.name))).toBe(false)
    expect(
      layers.some(
        (layer) =>
          layer.fill === "ink" && layer.color !== undefined && layer.color !== spot && layer.color !== rain.shadow,
      ),
    ).toBe(true)
  })

  it("draws a glowing gate for the gate script and a wall, not a sky, indoors", () => {
    const outdoor = inkBackdrop({ ...props, setting: "street", script: gate }, 600, 800, lines)
    expect(outdoor.some((layer) => layer.name === "Gate glow" && layer.glow === gate.accent)).toBe(true)
    expect(outdoor.some((layer) => layer.name === "Rain")).toBe(false)
    const room = inkBackdrop({ ...props, setting: "bedroom", script: rain }, 600, 800, lines)
    expect(room[0]?.name).toBe("Wall")
    expect(room.some((layer) => layer.name.startsWith("Bokeh"))).toBe(false)
    expect(room.some((layer) => layer.name === "Rain")).toBe(true)
  })
})
