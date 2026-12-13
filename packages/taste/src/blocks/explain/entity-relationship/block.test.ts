import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"
import { layersOf } from "../../../testing/layers.js"

const theme = styles[0]!.theme
const wide = formats[0]!
const deck = { theme, size: wide.size }

it("labels both relationship ends and distinguishes the two kinds of identity", () => {
  const layers = layersOf("entity-relationship", theme, wide)
  const links = layers.filter(({ name }) => name.startsWith("Relationship: "))
  expect(links.map(({ dash }) => dash)).toEqual(["dash", "solid", "dash"])
  const verbs = layers.filter(({ name }) => name.startsWith("Verb: ")).map(({ chars }) => chars)
  expect([...links.flatMap(({ chars }) => (chars ? [chars] : [])), ...verbs]).toEqual(
    expect.arrayContaining(["places", "contains", "names"]),
  )
  const drawn = doom.doomFromTree({ ...deck, slides: [{ children: [block("entity-relationship", {}, deck)] }] })
  const ends = [...drawn.doom.nodes.values()].flatMap((node) => {
    const geometry = doom.propOf(node, "geometry")
    return geometry?.kind === "line" ? [geometry.arrows] : []
  })
  expect(ends).toEqual([
    ["exactly-one", "zero-or-many"],
    ["exactly-one", "one-or-many"],
    ["zero-or-many", "exactly-one"],
  ])
  expect(layers.some(({ name }) => name.startsWith("Multiplicity: "))).toBe(false)
  expect(layers.find(({ name }) => name === "Roles: order_id")?.chars).toBe("PK")
  expect(layers.filter(({ name }) => name === "Roles: order_id").map(({ chars }) => chars)).toContain("PK, FK")
  expect(layers.some(({ chars }) => chars === "email_address")).toBe(true)
})

it("requires known cardinalities for physical relationships", () => {
  expect(() =>
    block(
      "entity-relationship",
      {
        links: [
          {
            from: "Customer",
            to: "Order",
            verb: "places",
            fromCount: "",
            toCount: "0..*",
            identity: "non-identifying",
          },
        ],
      },
      deck,
    ),
  ).toThrow(/links.*min\.\.max/)
})

it("refuses a relationship routed through another entity", () => {
  const links = [
    {
      from: "Customer",
      to: "Order line",
      verb: "orders",
      fromCount: "1..1",
      toCount: "0..*",
      identity: "non-identifying",
    },
  ]
  expect(() => block("entity-relationship", { links }, deck)).toThrow(/links.*next to.*data table/)
})
