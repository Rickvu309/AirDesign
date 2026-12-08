import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"
import { layersOf } from "../../../testing/layers.js"

const theme = styles[0]!.theme
const wide = formats[0]!
const deck = { theme, size: wide.size }

it("introduces one library system with four directed and individually labelled relationships", () => {
  const layers = layersOf("system-context", theme, wide)
  expect(layers.find(({ name }) => name === "Heading")?.chars).toBe("System Context diagram for Library Loans")
  expect(layers.filter(({ shape, hasArrowhead, chars }) => shape === "line" && hasArrowhead && chars)).toHaveLength(4)
  expect(layers.filter(({ chars }) => chars?.includes("[Person]"))).toHaveLength(2)
  expect(layers.filter(({ chars }) => chars?.includes("[Software System]"))).toHaveLength(3)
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
