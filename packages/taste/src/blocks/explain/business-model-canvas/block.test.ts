import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { block, formats, styles } from "../../../index.js"
import { layersOf } from "../../../testing/layers.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const name = "business-model-canvas"
const format = formats[0]!
const theme = styles[0]!.theme
const properties = [
  "partners",
  "activities",
  "resources",
  "value",
  "relationships",
  "channels",
  "customers",
  "costs",
  "revenue",
]

it("keeps the canonical five bays over the two aligned financial compartments", () => {
  const layers = layersOf(name, theme, format)
  const rect = (name: string) => layers.find((layer) => layer.name === name)!.box
  const partners = rect("Key Partners")
  const activities = rect("Key Activities")
  const resources = rect("Key Resources")
  const value = rect("Value Propositions")
  const relationships = rect("Customer Relationships")
  const channels = rect("Channels")
  const customers = rect("Customer Segments")
  const costs = rect("Cost Structure")
  const revenue = rect("Revenue Streams")
  for (const [left, right] of [
    [partners, activities],
    [activities, value],
    [value, relationships],
    [relationships, customers],
  ]) {
    expect(left!.x).toBeLessThan(right!.x)
    expect(left!.y).toBe(right!.y)
  }
  expect(new Set([partners, activities, value, relationships, customers].map(({ w }) => w)).size).toBe(1)
  expect(activities.x).toBe(resources.x)
  expect(activities.y).toBeLessThan(resources.y)
  expect(relationships.x).toBe(channels.x)
  expect(relationships.y).toBeLessThan(channels.y)
  expect(costs.y).toBe(revenue.y)
  expect(costs.y).toBeGreaterThan(resources.y)
  expect(costs.x).toBe(partners.x)
  expect(revenue.x + revenue.w).toBeCloseTo(customers.x + customers.w)
})

it("keeps all nine areas with explicit gaps and accepts up to three short entries per area", () => {
  const draw = (props: object) => block(name, props, { theme, size: format.size, room: { w: 1232, h: 640 } })
  const props = Object.fromEntries(properties.map((key) => [key, ""]))
  const tree = draw({ ...props, customers: "Office teams", value: "On-site bike servicing" })
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [tree] }] })
  const words = [...grown.doom.nodes.values()].map((node) => doom.propOf(node, "text")?.chars)
  expect(words.filter((text) => text === "To be validated")).toHaveLength(7)
  expect(() =>
    draw(Object.fromEntries(properties.map((key) => [key, "First item\nSecond item\nLast entry"]))),
  ).not.toThrow()
})

it("bullets each independent financial entry", () => {
  const tree = block(name, {}, { theme, size: format.size })
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [tree] }] })
  const textOf = (name: string) => [...grown.doom.nodes.values()].find((node) => doom.propOf(node, "name") === name)
  expect(doom.propOf(textOf("Cost Structure entries"), "text")?.paras.map(({ list }) => list)).toEqual([
    "bullet",
    "bullet",
    "bullet",
  ])
  expect(doom.propOf(textOf("Revenue Streams entries"), "text")?.paras.map(({ list }) => list)).toEqual([
    "bullet",
    "bullet",
  ])
})

it.each(styles)("fits three entries with a wrap in a stacked half-bay in $id", ({ theme }) => {
  const entries = Object.fromEntries(properties.map((key) => [key, "First item\nSecond item\nLast entry"]))
  for (const format of formats) {
    const props = { ...entries, activities: "Tune hubs\nOil chains\nInspect fleet bikes" }
    expect(() => block(name, props, { theme, size: format.size, room: { w: 1232, h: 640 } })).not.toThrow()
  }
})

it.each([
  [
    "a fourth entry in an area",
    { value: "One\nTwo\nThree\nFour" },
    { field: "value", code: "block-count", note: /4 entries in Value Propositions .* paired canvases/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("business-model-canvas", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("business-model-canvas", {}).notes).toEqual([])
  expect(notedDraw("business-model-canvas", { costs: "One\nTwo\nThree\nFour\nFive" }).refused).toMatch(/^box: .*px/)
})
