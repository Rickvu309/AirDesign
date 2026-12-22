import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"
import { layersOf } from "../../../testing/layers.js"
import { notedDraw } from "../../../testing/noted-draw.js"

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

it("runs each relationship through the entity headers, clear of every field row, with no key", () => {
  const layers = layersOf("entity-relationship", theme, wide)
  const fields = layers.filter(({ name }) => name.startsWith("Field: "))
  const links = layers.filter(({ name }) => name.startsWith("Relationship: "))
  expect(links).toHaveLength(3)
  for (const { box } of links) {
    const y = box.y + box.h / 2
    expect(fields.filter((field) => field.box.y < y && field.box.y + field.box.h > y)).toEqual([])
    const titles = layers.filter(
      ({ name, box: title }) => name.endsWith(" title") && title.y <= y && title.y + title.h >= y,
    )
    expect(titles.length).toBeGreaterThanOrEqual(2)
  }
  expect(layers.some(({ name }) => name === "Note")).toBe(false)
})

const model = (count: number, fields: number) => ({
  path: [],
  entities: Array.from({ length: count }, (_, at) => ({
    name: `E${String(at + 1)}`,
    fields: Array.from({ length: fields }, (_, field) => `field_${String(field)}`).join("\n"),
  })),
  links: Array.from({ length: count - 1 }, (_, at) => ({
    from: `E${String(at + 1)}`,
    to: `E${String(at + 2)}`,
    verb: "owns",
    fromCount: "1..1",
    toCount: "0..*",
    identity: "identifying",
  })),
})

it("draws long entities and a third row with a note, and refuses what is too tall in px", () => {
  expect(notedDraw("entity-relationship", {}).notes).toEqual([])
  const long = notedDraw("entity-relationship", model(4, 7))
  expect(long).toMatchObject({ refused: undefined, problems: [] })
  expect(long.notes).toContainEqual({
    field: "entities",
    code: "block-count",
    note: expect.stringContaining('"E1" has 7 fields'),
  })
  const rows = notedDraw("entity-relationship", model(9, 1))
  expect(rows).toMatchObject({ refused: undefined, problems: [] })
  expect(rows.notes).toContainEqual(expect.objectContaining({ note: expect.stringContaining("9 entities") }))
  expect(rows.named("Entity: E7").y).toBeGreaterThan(rows.named("Entity: E6").y)
  expect(notedDraw("entity-relationship", model(9, 3)).refused).toMatch(/^box: .*px of height/)
})
