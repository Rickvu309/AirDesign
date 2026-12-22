import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { block, formats, lineProblems, problemRules, styles } from "../../../index.js"
import { layersOf } from "../../../testing/layers.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const measure = doom.measureWith({})
const start = { name: "CardPayment", operations: "+charge(sum: Money): Receipt" }
const end = { name: "PaymentMethod", kind: "interface", operations: "+charge(sum: Money): Receipt" }

it("draws UML marks and visibility in place with no key", () => {
  for (const { id, theme } of styles)
    for (const format of formats) {
      const layers = layersOf("class-diagram", theme, format)
      expect(
        layers.some(({ name }) => /^(Notation|Classifier|Relationship) key$/.test(name)),
        `${id} / ${format.name}`,
      ).toBe(false)
      expect(
        layers.some(({ chars }) => chars?.startsWith("+charge(")),
        `${id} / ${format.name}`,
      ).toBe(true)
    }
})

it("notes records and plain associations with a pointer to entity-relationship", () => {
  const classifiers = [
    { name: "Customer", attributes: "id: UUID" },
    { name: "Order", attributes: "id: UUID" },
  ]
  const links = [{ from: "Customer", to: "Order", kind: "association" }]
  const deck = { theme: styles[0]!.theme, size: formats[0]!.size }
  for (const props of [
    { classifiers, links },
    { classifiers: [start, end], links: [] },
  ]) {
    const drawn = notedDraw("class-diagram", props)
    expect(drawn).toMatchObject({ refused: undefined, problems: [] })
    expect(drawn.notes).toEqual([
      {
        field: "classifiers",
        code: "block-form",
        note: expect.stringMatching(/operation signature.*typed UML.*entity-relationship/),
      },
    ])
  }
  expect(() =>
    block(
      "class-diagram",
      {
        classifiers: [{ ...start, operations: "charge(sum: Money): Receipt" }, end],
        links: [{ from: start.name, to: end.name, kind: "realisation" }],
      },
      deck,
    ),
  ).toThrow(/signatures with visibility/)
})

it("requires a visible type for every named parameter", () => {
  const deck = { theme: styles[0]!.theme, size: formats[0]!.size }
  const links = [{ from: start.name, to: end.name, kind: "realisation" }]
  const heading = "Card payments implement the contract"
  const drawing = (operations: string) =>
    block("class-diagram", { heading, classifiers: [{ ...start, operations }, end], links }, deck)
  expect(() => drawing("+charge(sum: Money, method): Receipt")).toThrow(/operation signatures/)
  expect(() => drawing("+charge(sum: Money, method: Map<Key, Value>): Receipt")).not.toThrow()
})

it.each([
  ["generalisation", "solid", false, "M0 0L24 10L0 20Z"],
  ["realisation", "dash", false, "M0 0L24 10L0 20Z"],
  ["composition", "solid", true, "M0 10L12 0L24 10L12 20Z"],
  ["aggregation", "solid", false, "M0 10L12 0L24 10L12 20Z"],
] as const)("joins the %s shaft to the outside of its UML marker", (kind, dash, filled, d) => {
  const props = {
    heading: "Card payments follow one contract",
    classifiers: [start, end],
    links: [{ from: start.name, to: end.name, kind }],
  }
  for (const { theme } of styles)
    for (const { size } of formats) {
      const deck = { theme, size }
      const room = { x: 0, y: 0, w: 1060, h: 448 }
      const {
        doom: fold,
        ids,
        slides,
      } = doom.doomFromTree({
        ...deck,
        slides: [{ children: [block("class-diagram", props, { ...deck, room })] }],
      })
      const slide = slides[0]!
      const layers = doom.resolveSlide(fold, slide, measure)
      const graph = layers[0]?.children[0]?.children.find(({ id }) => id === ids.Classifiers)
      const drawn = (name: string) => graph?.children.find(({ id }) => id === ids[name])
      const link = drawn("Relation: CardPayment → PaymentMethod")
      const a = drawn("Classifier: CardPayment")
      const b = drawn("Classifier: PaymentMethod")
      const marker = b?.children.find(({ id }) => id === ids["End: CardPayment → PaymentMethod"])
      expect(marker?.geometry).toMatchObject({ kind: "path", d })
      expect(marker?.fills).toHaveLength(filled ? 1 : 0)
      expect(marker?.box.x).toBe(-24)
      expect(link?.stroke?.dash).toBe(dash)
      expect(link?.box.w).toBe(136)
      expect(link?.box.x).toBe(a!.box.x + a!.box.w)
      expect(link!.box.x + link!.box.w).toBe(b!.box.x + marker!.box.x)
      expect(link?.box.y).toBeCloseTo(b!.box.y + marker!.box.y + marker!.box.h / 2)
      expect(lineProblems(fold, layers, "all")).toEqual([])
      expect(doom.layoutProblems(fold, slides, measure, problemRules)).toEqual([])
    }
})

const classes = (count: number, attributes: number) => ({
  path: [],
  classifiers: Array.from({ length: count }, (_, at) => ({
    name: `C${String(at + 1)}`,
    operations: "+run(): Int",
    attributes: Array.from({ length: attributes }, (_, field) => `+a${String(field)}: Int`).join("\n"),
  })),
  links: [{ from: "C1", to: "C2", kind: "composition" }],
})

it("draws a long classifier with a note and refuses a third row in px", () => {
  expect(notedDraw("class-diagram", {}).notes).toEqual([])
  const long = notedDraw("class-diagram", classes(2, 9))
  expect(long).toMatchObject({ refused: undefined, problems: [] })
  expect(long.notes).toContainEqual({
    field: "classifiers",
    code: "block-count",
    note: expect.stringContaining('"C1" has 10 member lines'),
  })
  const many = notedDraw("class-diagram", classes(7, 1))
  expect(many.notes).toContainEqual(expect.objectContaining({ note: expect.stringContaining("7 classifiers") }))
  expect(many.refused).toMatch(/^box: .*px of height/)
})
