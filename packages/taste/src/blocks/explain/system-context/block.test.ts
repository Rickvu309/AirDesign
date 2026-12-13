import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"
import { layersOf } from "../../../testing/layers.js"
import { systemContext } from "./testing/measure.js"

const theme = styles[0]!.theme
const wide = formats[0]!
const deck = { theme, size: wide.size }

it("introduces one library system with four directed and individually labelled relationships", () => {
  const layers = layersOf("system-context", theme, wide)
  expect(layers.find(({ name }) => name === "Heading")?.chars).toBe("Library Loans system context")
  expect(layers.filter(({ shape, hasArrowhead, chars }) => shape === "line" && hasArrowhead && chars)).toHaveLength(4)
  expect(layers.find(({ name }) => name === "System in scope words")?.chars).toBe(
    "Library Loans\nTracks book loans\nSoftware system",
  )
  expect(layers.filter(({ shape }) => shape === "icon")).toHaveLength(5)
  expect(layers.filter(({ chars }) => chars?.endsWith("\nPerson"))).toHaveLength(2)
  expect(layers.filter(({ chars }) => chars?.endsWith("\nSoftware system"))).toHaveLength(3)
  expect(layers.find(({ name }) => name === "System in scope")?.stroke).toBeGreaterThan(0)
  expect(layers.filter(({ name, hasArrowhead }) => name.startsWith("Key:") && hasArrowhead)).toHaveLength(1)
})

it("distinguishes external cards by outline weight in the drawing and key", () => {
  const layers = layersOf("system-context", theme, wide)
  const find = (name: string) => layers.find((layer) => layer.name === name)!
  const outside = find("Key: Outside the system swatch")
  expect(outside.stroke).toBeGreaterThan(0)
  for (const name of ["Neighbour: Librarian", "Neighbour: Email service"]) {
    expect(find(name).stroke).toBe(outside.stroke)
    expect(find(name).filled).toBe(outside.filled)
  }
  expect(find("System in scope").filled).toBeFalsy()
  expect(find("System in scope").stroke).toBeGreaterThan(outside.stroke!)
  expect(find("System in scope").stroke).toBe(find("Key: System in scope swatch").stroke)
  expect(outside.filled).toBeFalsy()
})

it("refuses a generic relationship without inventing an interaction", () => {
  expect(() =>
    block(
      "system-context",
      {
        neighbours: [
          { name: "Member", kind: "person", description: "Borrows books", direction: "in", interaction: "Uses" },
          {
            name: "Catalogue",
            kind: "system",
            description: "Lists books",
            direction: "out",
            interaction: "Checks stock in",
          },
        ],
      },
      deck,
    ),
  ).toThrow(/neighbours.*intent/i)
})

it("draws six neighbours on a wide slide and refuses the same scope in 4:3", () => {
  const props = {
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
    const target = layers.find(({ name }) => name === "System in scope")!.box.w
    const widths = layers
      .filter(({ name }) => cards.has(name))
      .map(({ box }) => box.w)
      .toSorted((a, b) => a - b)
    const expected = (target / ((widths[1]! + widths[2]!) / 2)) * 100
    const [measured] = systemContext["system-context-target-width"](layers)
    expect(measured).toBeCloseTo(expected, 6)
    expect(measured).toBeGreaterThanOrEqual(100)
    expect(measured).toBeLessThanOrEqual(113)
  },
)
