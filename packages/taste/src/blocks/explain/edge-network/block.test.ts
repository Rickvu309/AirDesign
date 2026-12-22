import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { BlockPropertyError, block, blockOf, formats, styles } from "../../../index.js"
import { layersOf } from "../../../testing/layers.js"
import { sampleLinks } from "./sample.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const deck = { theme: styles[0]!.theme, size: formats[0]!.size }

describe("edge network signature", () => {
  it("directs pins with no legs to location-map", () => {
    expect(() => block("edge-network", { links: [] }, deck)).toThrow(
      new BlockPropertyError("links", "edge-network: pins with no legs: use location-map"),
    )
  })

  it("directs a timed hop list without a map to request-path", () => {
    expect(() => block("edge-network", { hops: [{ name: "Viewer", ms: 20 }] }, deck)).toThrow(
      new BlockPropertyError("coordinates", "edge-network: a hop list with a time budget and no map: use request-path"),
    )
  })

  it("requires all three endpoint roles", () => {
    expect(() =>
      block(
        "edge-network",
        { parts: [], coordinates: {}, links: [{ from: "Madrid", to: "Paris", over: "HTTPS" }] },
        deck,
      ),
    ).toThrow(/require a viewer, a point of presence and an origin/)
  })

  it("requires coordinates for an explicit system", () => {
    expect(() => block("edge-network", { links: [{ from: "Madrid", to: "Paris", over: "HTTPS" }] }, deck)).toThrow(
      /give WGS84 coordinates/,
    )
  })

  it("refuses zones", () => {
    expect(() => block("edge-network", { zones: [{ name: "Region" }] }, deck)).toThrow(/leave zones empty/)
  })
})

describe("geographic routes", () => {
  const endpoint = (name: string, type: string) => ({ name, type, layer: "", technology: "", does: "" })
  const leg = (from: string, to: string) => ({ from, to, over: "HTTPS" })

  it("crops the default geography at the map panel edges in both formats", () => {
    for (const format of formats) {
      const layers = layersOf("edge-network", deck.theme, format)
      const panel = layers.find(({ name }) => name === "Map background")!.box
      const land = layers.filter(({ name }) => name.startsWith("Region: ")).map(({ box }) => box)
      expect(Math.min(...land.map(({ y }) => y))).toBeCloseTo(panel.y)
      expect(Math.max(...land.map(({ y, h }) => y + h))).toBeCloseTo(panel.y + panel.h)
      expect(Math.max(...land.map(({ x, w }) => x + w))).toBeCloseTo(panel.x + panel.w)
    }
  })

  it("keys each visible service badge once and omits badges in icon-free styles", () => {
    for (const { theme, icons } of styles) {
      const layers = layersOf("edge-network", theme, formats[0]!)
      const serviceNames = layers.filter(({ name }) => name.startsWith("Service name: ")).map(({ chars }) => chars)
      const mapBadges = layers.filter(({ name }) => name.startsWith("Service: "))
      const keyBadges = layers.filter(({ name }) => name.startsWith("Sample service: "))
      expect(serviceNames).toEqual(icons === "none" ? [] : ["Amazon CloudFront", "Amazon S3"])
      expect(mapBadges).toHaveLength(icons === "none" ? 0 : 3)
      expect(keyBadges).toHaveLength(serviceNames.length)
    }
  })

  it("states a protocol every leg shares once, in the subtitle, not on each leg", () => {
    for (const format of formats) {
      const layers = layersOf("edge-network", styles[0]!.theme, format)
      expect(layers.filter(({ name }) => name.startsWith("Protocol: "))).toEqual([])
    }
  })

  it("keeps the shared protocol on each leg when the title and subtitle leave it out", () => {
    const names = (node: { readonly name?: string; readonly children?: readonly unknown[] }): string[] => [
      node.name ?? "",
      ...(node.children ?? []).flatMap((child) => names(child as typeof node)),
    ]
    const draw = block(
      "edge-network",
      {
        title: "A Paris request reaches Frankfurt",
        subtitle: "Illustrative request",
        parts: [endpoint("Lyon", "viewer"), endpoint("Paris", "pop"), endpoint("Frankfurt", "origin")],
        coordinates: { Lyon: [4.84, 45.76], Paris: [2.35, 48.86], Frankfurt: [8.68, 50.11] },
        links: [leg("Lyon", "Paris"), leg("Paris", "Frankfurt")],
      },
      deck,
    )
    expect(names(draw).filter((name) => name.startsWith("Protocol: "))).toHaveLength(2)
  })

  it("draws a co-located viewer and point of presence as distinct marks", () => {
    const draw = block(
      "edge-network",
      {
        parts: [endpoint("Paris viewer", "viewer"), endpoint("Paris edge", "pop"), endpoint("Frankfurt", "origin")],
        coordinates: { "Paris viewer": [2.35, 48.86], "Paris edge": [2.35, 48.86], Frankfurt: [8.68, 50.11] },
        links: [leg("Paris viewer", "Paris edge"), leg("Paris edge", "Frankfurt")],
      },
      deck,
    )
    expect(draw.name).toBe("Edge network")
  })

  it("draws eight endpoints and six legs in both slide formats", () => {
    const north = ["Vancouver", "Calgary", "Regina", "Winnipeg"]
    const south = ["Los Angeles", "Phoenix", "Albuquerque", "Dallas"]
    const roles = ["viewer", "pop", "regional-cache", "origin"]
    const props = {
      title: "Two cache misses reach separate origins",
      subtitle: "Illustrative routes across North America",
      parts: [north, south].flatMap((route) => route.map((name, index) => endpoint(name, roles[index]!))),
      coordinates: {
        Vancouver: [-123.12, 49.28],
        Calgary: [-114.07, 51.05],
        Regina: [-104.62, 50.45],
        Winnipeg: [-97.14, 49.9],
        "Los Angeles": [-118.24, 34.05],
        Phoenix: [-112.07, 33.45],
        Albuquerque: [-106.65, 35.08],
        Dallas: [-96.8, 32.77],
      },
      links: [north, south].flatMap((route) => route.slice(1).map((name, index) => leg(route[index]!, name))),
    }
    for (const { size } of formats)
      for (const { theme } of styles) expect(block("edge-network", props, { theme, size }).name).toBe("Edge network")
  })
})

const litLegNames = (props: object) => {
  const theme = styles[0]!.theme
  const size = formats[0]!.size
  const tree = block("edge-network", props, { theme, size })
  const { doom: drawn } = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  const legs = [...drawn.nodes.values()].filter((node) => doom.propOf(node, "name")?.startsWith("Leg: ") === true)
  expect(legs.filter((node) => doom.propOf(node, "stroke")?.dash === "dash")).toEqual([])
  return legs
    .filter((node) => String(JSON.stringify(doom.propOf(node, "strokes"))).includes("accent1"))
    .map((node) => doom.propOf(node, "name"))
    .sort()
}

it("lights the two legs into the shared cache, in any link order, and clears them on request", () => {
  const both = ["Leg: Berlin to Frankfurt", "Leg: Madrid to Frankfurt"]
  expect(litLegNames({})).toEqual(both)
  const defaults = Object.fromEntries(
    Object.entries(blockOf("edge-network")!.props).map(([key, { default: value }]) => [key, value]),
  )
  expect(litLegNames({ ...defaults, links: [...sampleLinks].reverse() })).toEqual(both)
  expect(litLegNames({ focus: [] })).toEqual([])
  expect(litLegNames({ focus: ["Dublin"] })).toEqual(["Leg: Frankfurt to Dublin"])
})

it("notes a leg with no protocol and more legs than read well, and refuses only a crowded map", () => {
  expect(notedDraw("edge-network", {}).notes).toEqual([])
  const defaults = Object.fromEntries(
    Object.entries(blockOf("edge-network")!.props).map(([key, { default: value }]) => [key, value]),
  )
  const silent = notedDraw("edge-network", { ...defaults, links: sampleLinks.map((link) => ({ ...link, over: "" })) })
  expect(silent).toMatchObject({ refused: undefined, problems: [] })
  expect(silent.notes[0]).toMatchObject({ field: "links", code: "block-form", note: expect.stringContaining("over") })
})
