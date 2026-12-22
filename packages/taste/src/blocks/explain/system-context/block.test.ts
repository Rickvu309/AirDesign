import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"
import { layersOf } from "../../../testing/layers.js"
import { systemContext } from "./testing/measure.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const theme = styles[0]!.theme
const wide = formats[0]!
const deck = { theme, size: wide.size }

it("introduces one library system with four directed and individually labelled relationships", () => {
  const layers = layersOf("system-context", theme, wide)
  const said = (name: string) => layers.find((layer) => layer.name === name)?.chars
  expect(said("Heading")).toBe("Library Loans system context")
  expect(layers.filter(({ shape, hasArrowhead, chars }) => shape === "line" && hasArrowhead && chars)).toHaveLength(4)
  expect([said("System in scope name"), said("System in scope role"), said("System in scope technology")]).toEqual([
    "Library Loans",
    "Tracks book loans",
    "Software system",
  ])
  expect(layers.filter(({ shape }) => shape === "icon")).toHaveLength(5)
  expect(layers.filter(({ name, chars }) => name.endsWith(" technology") && chars === "Person")).toHaveLength(2)
  expect(layers.filter(({ name, chars }) => name.endsWith(" technology") && chars === "Software system")).toHaveLength(
    3,
  )
  expect(layers.some(({ name }) => name.startsWith("Key"))).toBe(false)
})

it("draws every party as a square tile, people as a person symbol, and ink only on the system in scope in House", () => {
  const house = styles.find(({ id }) => id === "house")!.theme
  const layers = layersOf("system-context", house, wide)
  const find = (name: string) => layers.find((layer) => layer.name === name)!
  const tiles = ["Library member", "Librarian", "Library catalogue", "Email service"].map((name) =>
    find(`Neighbour: ${name}`),
  )
  const hub = find("System in scope")
  for (const { box, shape } of [...tiles, hub]) {
    expect(shape).not.toBe("ellipse")
    expect(box.w).toBe(box.h)
  }
  expect(tiles.map(({ box }) => box.w)).toEqual([140, 140, 140, 140])
  expect(hub.box.w).toBe(156)
  expect(layers.filter(({ shape }) => shape === "ellipse")).toEqual([])
  const tree = block("system-context", {}, { ...deck, theme: house })
  const drawn = JSON.stringify(tree)
  const nodes: { name: string; props: { fills?: unknown; strokes?: readonly unknown[] } }[] = []
  const walk = (node: unknown) => {
    const { name, props, children } = node as { name: string; props: never; children?: readonly unknown[] }
    nodes.push({ name, props })
    for (const child of children ?? []) walk(child)
  }
  walk(tree)
  const paint = (name: string) => nodes.find((node) => node.name === name)!.props
  for (const person of ["Library member", "Librarian"]) {
    const symbol = find(`Neighbour: ${person} icon`).box
    const tile = find(`Neighbour: ${person}`).box
    expect(symbol.x).toBeGreaterThan(tile.x)
    expect(symbol.x + symbol.w).toBeLessThan(tile.x + tile.w)
    expect(drawn).toContain(
      `"name":"Neighbour: ${person} icon","props":{"geometry":{"kind":"icon","name":"lucide/user-round"}`,
    )
  }
  expect(JSON.stringify(paint("System in scope").fills)).toContain('"var":"text"')
  expect(paint("System in scope").strokes).toEqual([])
  for (const outside of [
    "Neighbour: Library member",
    "Neighbour: Librarian",
    "Neighbour: Library catalogue",
    "Neighbour: Email service",
  ]) {
    expect(JSON.stringify(paint(outside).fills)).toContain('"var":"background"')
    expect(paint(outside).strokes).toHaveLength(1)
  }
  const member = find("Interaction: Library member").box
  const librarian = find("Interaction: Librarian").box
  expect(member.y + member.h).toBeLessThan(librarian.y - 24)
  expect(member.y + member.h).toBeGreaterThan(hub.box.y)
  expect(librarian.y).toBeLessThan(hub.box.y + hub.box.h)
  expect(find("Neighbour: Library member").box.x).toBeLessThan(hub.box.x)
  expect(find("Neighbour: Email service").box.x).toBeGreaterThan(hub.box.x)
  const classic = layersOf("system-context", theme, wide, undefined, { notation: "classic" })
  expect(classic.find(({ name }) => name === "Key")?.chars).toContain("system in scope")
})

const member = {
  name: "Member",
  kind: "person",
  description: "Borrows books",
  direction: "in",
  interaction: "Renews books",
}

it("notes a generic relationship and a single neighbour, and draws both", () => {
  expect(notedDraw("system-context", {}).notes).toEqual([])
  for (const [neighbours, code, said] of [
    [[member], "block-count", "one neighbour"],
    [
      [1, 2, 3, 4].map((at) => ({
        ...member,
        name: `Member ${String(at)}`,
        interaction: at === 1 ? "Uses" : "Renews books",
      })),
      "block-form",
      "intent",
    ],
  ] as const) {
    const drawn = notedDraw("system-context", { path: [], neighbours })
    expect(drawn).toMatchObject({ refused: undefined, problems: [] })
    expect(drawn.notes).toEqual([{ field: "neighbours", code, note: expect.stringContaining(said) }])
  }
})

it("refuses a relationship with no words and a seventh neighbour", () => {
  const silent = [
    { ...member, interaction: "" },
    { ...member, name: "Librarian" },
  ]
  expect(notedDraw("system-context", { path: [], neighbours: silent }).refused).toMatch(/^neighbours/)
  const seven = Array.from({ length: 7 }, (_, at) => ({ ...member, name: `Member ${String(at)}` }))
  expect(notedDraw("system-context", { path: [], neighbours: seven }).refused).toContain("2 to 6")
})

it("draws six neighbours on a wide slide and refuses the same scope in 4:3", () => {
  const props = {
    path: ["Library member"],
    neighbours: [
      {
        name: "Library member",
        kind: "person",
        description: "Borrows books",
        direction: "in",
        interaction: "Renews\nbooks in",
      },
      {
        name: "Catalogue",
        kind: "system",
        description: "Lists titles",
        direction: "out",
        interaction: "Checks stock in",
      },
      {
        name: "Email service",
        kind: "system",
        description: "Delivers notices",
        direction: "out",
        interaction: "Sends due dates to",
      },
      {
        name: "Librarian",
        kind: "person",
        description: "Helps borrowers",
        direction: "in",
        interaction: "Records\nreturns in",
      },
      {
        name: "Bookmobile",
        kind: "system",
        description: "Tracks mobile stock",
        direction: "out",
        interaction: "Shares stock with",
      },
      {
        name: "County catalogue",
        kind: "system",
        description: "Lists shared books",
        direction: "out",
        interaction: "Checks holdings in",
      },
    ],
  }
  expect(block("system-context", props, deck)).toHaveProperty("children")
  expect(() => block("system-context", props, { ...deck, size: formats[1]!.size })).toThrow(
    /hub and spoke.*architecture/,
  )
})

it.each(styles.flatMap((style) => formats.map((format) => [style.name, format.size.w, style.theme, format] as const)))(
  "measures the system in scope against whole neighbour cards, not their icons and words, in %s at %i",
  (_, __, look, format) => {
    const layers = layersOf("system-context", look, format)
    const cards = new Set(
      ["Library member", "Library catalogue", "Email service", "Librarian"].map((n) => `Neighbour: ${n}`),
    )
    const cardIds = new Set(layers.filter(({ name }) => cards.has(name)).map(({ id }) => id))
    expect(layers.some(({ name, parent }) => name.startsWith("Neighbour: ") && cardIds.has(parent ?? ""))).toBe(true)
    const hub = layers.find(({ name }) => name === "System in scope")!
    const side = hub.filled === true ? "w" : "h"
    const sizes = layers
      .filter(({ name }) => cards.has(name))
      .map(({ box }) => box[side])
      .toSorted((a, b) => a - b)
    const expected = (hub.box[side] / ((sizes[1]! + sizes[2]!) / 2)) * 100
    const [measured] = systemContext["system-context-target-width"](layers)
    expect(measured).toBeCloseTo(expected, 6)
    expect(measured).toBeGreaterThanOrEqual(100)
    expect(measured).toBeLessThanOrEqual(113)
  },
)
