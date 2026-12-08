import fc from "fast-check"
import { definitionLimits, limits } from "../model/index.js"
import { describe, expect, it } from "vitest"

import { type Definition, instanceLimits, type Layer, type Parts } from "./definition.js"
import { type Expanded, expand } from "./expand.js"
import { readDefinition } from "./read-definition.js"
import { isInstanceFault } from "./refused.js"
import { featureCards, parts } from "./testing/definitions.js"

type Card = { readonly icon?: string; readonly title?: string; readonly line?: string }

function expanded(definition: Definition, given: object = {}): Expanded {
  const result = expand(definition, given, parts)
  if (isInstanceFault(result)) throw new Error(JSON.stringify(result))
  return result
}

const cardsOf = (given: object): readonly Layer[] => expanded(featureCards, given).layer.children!.at(-1)!.children!
const givenOf = (layer: Layer) => (layer.props as { readonly given: Readonly<Record<string, unknown>> }).given

const words = fc.stringMatching(/^[A-Z][a-z]{0,8}( [a-z]{1,8}){0,2}$/u)
const cards = fc.uniqueArray(
  fc.record({ icon: fc.constantFrom("zap", "users", "shield"), title: words, line: words }),
  {
    minLength: 3,
    maxLength: 6,
    selector: (card) => card.title.toLowerCase(),
  },
)

const withCards = (cardsSlot: object, node: object = { type: "shape", name: { $item: "title" } }) => ({
  definition: "rows",
  kind: "block",
  v: 1,
  props: {
    points: { type: "list", of: { type: "text", default: "" }, default: ["One"], most: 4 },
    cards: {
      type: "list",
      of: { icon: { type: "icon", default: "zap" }, title: { type: "text", default: "Card" } },
      key: "title",
      default: [{ title: "One" }],
      most: 6,
      ...cardsSlot,
    },
  },
  root: { type: "frame", name: "Rows", children: [{ $repeat: "cards", key: ".", node }] },
})

describe("a list whose items are records", () => {
  it("reads as a definition", () => {
    expect(readDefinition(featureCards, parts)).toBe(featureCards)
  })

  it("draws one card per record, keyed by its title and fed by its fields", () => {
    const drawn = cardsOf({})
    expect(drawn.map((card) => card.key)).toEqual(["cards:Fast", "cards:Shared", "cards:Safe"])
    expect(drawn[0]!.children!.map((layer) => givenOf(layer))).toEqual([
      { name: "Icon Fast", icon: "zap" },
      { name: "Title Fast", text: "Fast" },
      { name: "Line Fast", text: "Opens a 50-slide deck in under a second" },
    ])
  })

  it("gives a field an item leaves out its default, and tests a field with $when", () => {
    const drawn = cardsOf({ cards: [{ title: "A" }, { title: "B", line: "Bee" }, { title: "C", icon: "users" }] })
    expect(drawn.map((card) => card.children!.map((layer) => givenOf(layer).name))).toEqual([
      ["Icon A", "Title A"],
      ["Icon B", "Title B", "Line B"],
      ["Icon C", "Title C"],
    ])
    expect(givenOf(drawn[0]!.children![0]!).icon).toBe("sparkles")
    expect(expanded(featureCards, { cards: [{ title: "A" }, { title: "B" }, { title: "C" }] }).props.cards).toEqual([
      { icon: "sparkles", title: "A", line: "" },
      { icon: "sparkles", title: "B", line: "" },
      { icon: "sparkles", title: "C", line: "" },
    ])
  })

  it("gives the same tree for the same records", () => {
    fc.assert(
      fc.property(cards, (given) => {
        expect(expanded(featureCards, { cards: given })).toEqual(expanded(featureCards, { cards: given }))
      }),
    )
  })

  it("changes only the card whose record changed", () => {
    fc.assert(
      fc.property(cards, fc.nat(), fc.constantFrom("icon", "line"), words, (given, pick, field, next) => {
        const at = pick % given.length
        const value = field === "icon" ? "zap-off" : next
        fc.pre(value !== given[at]![field])
        const changed = given.map((card, index) => (index === at ? { ...card, [field]: value } : card))
        const before = cardsOf({ cards: given })
        const after = cardsOf({ cards: changed })
        const moved = before.flatMap((card, index) =>
          JSON.stringify(card) === JSON.stringify(after[index]) ? [] : [index],
        )
        expect(moved).toEqual([at])
      }),
    )
  })

  it("keeps each card's key and layers when the records are reordered", () => {
    fc.assert(
      fc.property(
        cards.chain((given) =>
          fc.tuple(fc.constant(given), fc.shuffledSubarray([...given], { minLength: given.length })),
        ),
        ([given, reordered]) => {
          const byKey = (list: readonly Card[]) => new Map(cardsOf({ cards: list }).map((card) => [card.key, card]))
          const after = byKey(reordered)
          expect([...after.keys()]).toEqual(reordered.map((card) => `cards:${card.title!}`))
          expect(new Map([...after].sort())).toEqual(new Map([...byKey(given)].sort()))
        },
      ),
    )
  })

  it.each(["constructor", "toString", "key", "hasOwnProperty"])("reads a field named %s as its own value", (name) => {
    const raw = withCards(
      {
        of: { [name]: { type: "text", default: "d" }, title: { type: "text", default: "t" } },
        default: [{ title: "t" }],
      },
      { type: "shape", name: { $item: name } },
    )
    const definition = readDefinition(raw, parts) as Definition
    expect(isInstanceFault(definition)).toBe(false)
    expect(
      expanded(definition, { cards: [{ title: "a", [name]: "mine" }, { title: "b" }] }).layer.children!.map(
        (row) => row.name,
      ),
    ).toEqual(["mine", "d"])
  })

  it("tests a field's value with is and isNot", () => {
    const raw = withCards(
      {},
      {
        type: "frame",
        name: { $item: "title" },
        children: [
          { type: "shape", name: "Zap", $when: { slot: { $item: "icon" }, is: "zap" } },
          { type: "shape", name: "Other", $when: { slot: { $item: "icon" }, isNot: "zap" } },
        ],
      },
    )
    const definition = readDefinition(raw, parts) as Definition
    const rows = expanded(definition, { cards: [{ title: "a" }, { title: "b", icon: "users" }] }).layer.children!
    expect(rows.map((row) => row.children!.map((each) => each.name))).toEqual([["Zap"], ["Other"]])
  })

  it(`counts the words of a copied list of records toward the ${String(limits.body)} bytes`, () => {
    const line = "w".repeat(3_000)
    const raw = withCards(
      {
        of: { title: { type: "text", default: "t" }, line: { type: "text", default: "" } },
        most: 300,
        default: [{ title: "t" }],
      },
      { $part: "card", props: { name: { $item: "title" }, all: { $slot: "cards" } } },
    )
    const definition = readDefinition(raw, parts) as Definition
    const given = Array.from({ length: 20 }, (_, at) => ({ title: `t${String(at)}`, line }))
    expect(expand(definition, { cards: given }, parts)).toEqual({
      refused: "definition",
      field: "root",
      expect: { code: "bytes", most: limits.body },
    })
  })
})

const field = (name: string) => `props.cards.of.${name}`
const fields = Array.from({ length: instanceLimits.fields + 1 }, (_, at) => [
  `f${String(at)}`,
  { type: "text", default: "x" },
])

describe("refusing a hostile list of records", () => {
  it.each([
    [
      "a field named __proto__",
      { of: JSON.parse('{"__proto__": {"type": "text", "default": ""}, "title": {"type": "text", "default": "t"}}') },
      field("__proto__"),
      { code: "slot-name" },
    ],
    [
      "two fields that differ only by case",
      { of: { title: { type: "text", default: "t" }, tiTle: { type: "text", default: "t" } } },
      field("tiTle"),
      { code: "distinct" },
    ],
    [
      "a field that is itself a list",
      {
        of: {
          title: { type: "text", default: "t" },
          tags: { type: "list", of: { type: "text", default: "" }, default: [], most: 2 },
        },
      },
      field("tags.type"),
      { code: "no-nesting" },
    ],
    [
      "a list of lists",
      { of: { type: "list", of: { type: "text", default: "" }, default: [], most: 2 } },
      "props.cards.of.type",
      { code: "no-nesting" },
    ],
    [
      `more than ${String(instanceLimits.fields)} fields`,
      { of: Object.fromEntries([["title", { type: "text", default: "t" }], ...fields]) },
      "props.cards.of",
      { code: "size", most: instanceLimits.fields },
    ],
    ["no key", { key: undefined }, "props.cards.key", { code: "present" }],
    ["a key that names no text field", { key: "icon" }, "props.cards.key", { code: "one-of", options: ["title"] }],
    [
      `a most above ${String(limits.elements)}`,
      { most: limits.elements + 1 },
      "props.cards.most",
      { code: "whole-number", least: 1, most: limits.elements },
    ],
    [
      "a default whose key repeats",
      { default: [{ title: "One" }, { title: "one" }] },
      "props.cards.default[1].title",
      { code: "distinct" },
    ],
    [
      `a description over ${String(instanceLimits.description)} bytes`,
      { description: "d".repeat(instanceLimits.description + 1) },
      "props.cards.description",
      { code: "bytes", most: instanceLimits.description },
    ],
    ["a description on two lines", { description: "One\nTwo" }, "props.cards.description", { code: "one-line" }],
    ["an empty description", { description: " " }, "props.cards.description", { code: "text" }],
  ])("refuses %s", (_, slot, at, wanted) => {
    expect(readDefinition(JSON.parse(JSON.stringify(withCards(slot))), parts)).toEqual({
      refused: "definition",
      field: at,
      expect: wanted,
    })
  })

  it("reads a description at its cap", () => {
    const raw = withCards({ description: "d".repeat(instanceLimits.description) })
    expect(isInstanceFault(readDefinition(raw, parts))).toBe(false)
  })

  it("refuses a key on a list of text", () => {
    const raw = {
      ...withCards({}),
      props: { ...withCards({}).props, points: { ...withCards({}).props.points, key: "title" } },
    }
    expect(readDefinition(raw, parts)).toMatchObject({ field: "props.points.key", expect: { code: "one-of" } })
  })

  it.each([
    [
      "a field the record does not have",
      { type: "shape", name: { $item: "subtitle" } },
      "root.children[0].node.name.$item",
      { code: "one-of", options: ["icon", "title"] },
    ],
    [
      "the whole record",
      { type: "shape", name: { $item: true } },
      "root.children[0].node.name.$item",
      { code: "one-of", options: ["icon", "title"] },
    ],
    [
      "a field in a $when that the record does not have",
      { type: "shape", name: "Row", $when: { present: { $item: "subtitle" } } },
      "root.children[0].node.$when.present.$item",
      { code: "one-of", options: ["icon", "title"] },
    ],
    [
      "a field in a $when with a second key",
      { type: "shape", name: "Row", $when: { present: { $item: "title", $slot: "cards" } } },
      "root.children[0].node.$when.present.$slot",
      { code: "one-of", options: ["$item"] },
    ],
  ])("refuses $item naming %s", (_, node, at, wanted) => {
    expect(readDefinition(withCards({}, node), parts)).toEqual({ refused: "definition", field: at, expect: wanted })
  })

  it("refuses $item naming a field in a repeat over a list of text", () => {
    const raw = {
      ...withCards({}),
      root: {
        type: "frame",
        name: "Rows",
        children: [{ $repeat: "points", key: ".", node: { type: "shape", name: { $item: "title" } } }],
      },
    }
    expect(readDefinition(raw, parts)).toEqual({
      refused: "definition",
      field: "root.children[0].node.name.$item",
      expect: { code: "one-of", options: [true] },
    })
  })

  it("refuses $item naming a field outside a repeat, and inside a part's own definition", () => {
    const outside = { ...withCards({}), root: { type: "frame", name: { $item: "title" } } }
    expect(readDefinition(outside, parts)).toEqual({
      refused: "definition",
      field: "root.name.$item",
      expect: { code: "inside-repeat" },
    })
    const part = {
      definition: "card-part",
      kind: "part",
      v: 1,
      props: {},
      root: { type: "frame", name: "Card", children: [{ type: "shape", name: { $item: "title" } }] },
    }
    expect(readDefinition(part, parts)).toEqual({
      refused: "definition",
      field: "root.children[0].name.$item",
      expect: { code: "inside-repeat" },
    })
  })

  it("refuses a $when on a field outside a repeat", () => {
    const raw = {
      ...withCards({}),
      root: {
        type: "frame",
        name: "Rows",
        children: [{ type: "shape", name: "Row", $when: { present: { $item: "title" } } }],
      },
    }
    expect(readDefinition(raw, parts)).toEqual({
      refused: "definition",
      field: "root.children[0].$when.present.$item",
      expect: { code: "inside-repeat" },
    })
  })

  it("still refuses a repeat directly inside a repeat", () => {
    const raw = withCards({}, { $repeat: "points", key: ".", node: { type: "shape", name: "Row" } })
    expect(readDefinition(raw, parts)).toEqual({
      refused: "definition",
      field: "root.children[0].node.$repeat",
      expect: { code: "one-root" },
    })
  })

  const definition = readDefinition(withCards({}), parts) as Definition
  const long = "K".repeat(limits.name + 1)

  it.each([
    ["an item with no key", [{ title: "a" }, { icon: "zap" }], "cards[1].title", { code: "present" }],
    ["an empty key", [{ title: "a" }, { title: "  " }], "cards[1].title", { code: "filled" }],
    ["a repeated key", [{ title: "a" }, { title: "a" }], "cards[1].title", { code: "distinct" }],
    ["keys that differ only by case", [{ title: "Plan" }, { title: "PLAN" }], "cards[1].title", { code: "distinct" }],
    [
      "keys that differ only by a combining mark",
      [{ title: "Cafe" }, { title: "Café" }],
      "cards[1].title",
      { code: "distinct" },
    ],
    [
      "keys that differ only by composition",
      [{ title: "Café" }, { title: "Café" }],
      "cards[1].title",
      { code: "distinct" },
    ],
    [
      `a key over ${String(limits.name)} characters`,
      [{ title: long }],
      "cards[0].title",
      { code: "name", most: limits.name },
    ],
    ["an item that is not a record", ["Plan"], "cards[0]", { code: "object" }],
    [
      "a field the record does not have",
      [{ title: "a", extra: "x" }],
      "cards[0].extra",
      { code: "one-of", options: ["icon", "title"] },
    ],
    [
      "an item with an own __proto__ key",
      [JSON.parse('{"title": "a", "__proto__": {"title": "b"}}')],
      "cards[0].__proto__",
      { code: "one-of", options: ["icon", "title"] },
    ],
    ["a field that is not text", [{ title: 3 }], "cards[0].title", { code: "text" }],
    [
      `an item over ${String(limits.valueBytes)} bytes`,
      [{ title: "a", icon: "i".repeat(limits.valueBytes) }],
      "cards[0]",
      { code: "bytes", most: limits.valueBytes },
    ],
    [
      "more items than most",
      Array.from({ length: 7 }, (_, at) => ({ title: String(at) })),
      "cards",
      { code: "list", least: 0, most: 6 },
    ],
  ])("refuses %s", (_, given, at, wanted) => {
    expect(expand(definition, { cards: given }, parts)).toEqual({ refused: "props", field: at, expect: wanted })
  })

  it(`refuses records whose values reach ${String(definitionLimits.bytes)} bytes as it reads them`, () => {
    const long = readDefinition(withCards({ most: 300 }), parts) as Definition
    const given = Array.from({ length: 300 }, (_, at) => ({ title: `t${String(at)}`, icon: "i".repeat(3_990) }))
    expect(expand(long, { cards: given }, parts)).toEqual({
      refused: "props",
      field: "cards[16]",
      expect: { code: "bytes", most: definitionLimits.bytes - 1 },
    })
  })

  it(`reads records at ${String(limits.valueBytes)} bytes each up to the cap on given values`, () => {
    const of = Object.fromEntries([
      ["title", { type: "text", default: "t" }],
      ...Array.from({ length: instanceLimits.fields - 1 }, (_, at) => [
        `f${String(at)}`,
        { type: "text", default: "" },
      ]),
    ])
    const node = { $part: "card", props: Object.fromEntries(Object.keys(of).map((name) => [name, { $item: name }])) }
    const big = readDefinition(withCards({ of, most: 9, default: [{ title: "t" }] }, node), parts) as Definition
    const filler = "w".repeat(Math.floor((limits.valueBytes - 8) / (instanceLimits.fields - 1)))
    const given = Array.from({ length: 9 }, (_, at) => ({
      title: `t${String(at)}`,
      ...Object.fromEntries(
        Object.keys(of)
          .slice(1)
          .map((name) => [name, filler]),
      ),
    }))
    expect(isInstanceFault(expand(big, { cards: given.slice(0, 8) }, parts))).toBe(false)
    expect(expand(big, { cards: given }, parts)).toEqual({
      refused: "props",
      field: "cards[8]",
      expect: { code: "bytes", most: definitionLimits.bytes - 1 },
    })
  })
})

describe("work that draws nothing", () => {
  const keys = (count: number, prefix: string) =>
    Array.from({ length: count }, (_, at) => ({ title: `${prefix}${String(at)}` }))
  const cardsOf = (most: number, given: readonly object[] = []) => ({
    type: "list",
    of: { title: { type: "text", default: "" } },
    key: "title",
    default: given,
    most,
  })
  const tooLong = { refused: "definition", field: "root", expect: { code: "bytes", most: limits.body } }

  it(`counts each row a $when hides as one of the ${String(limits.elements)} layers`, () => {
    const hidden = {
      $repeat: "cards",
      key: ".",
      node: { type: "shape", name: { $format: "Row {key}" }, $when: { slot: "shown", is: "yes" } },
    }
    const rows = (count: number) =>
      readDefinition(
        {
          definition: "hidden-rows",
          kind: "block",
          v: 1,
          props: {
            cards: {
              type: "list",
              of: { type: "text", default: "" },
              default: Array.from({ length: count }, (_, at) => String(at)),
              most: limits.elements,
            },
            shown: { type: "choice", options: ["no", "yes"], default: "no" },
          },
          root: { type: "frame", name: "Rows", children: [hidden] },
        },
        parts,
      ) as Definition
    expect(expand(rows(limits.elements), {}, parts)).toEqual({
      refused: "definition",
      field: "root",
      expect: { code: "size", most: limits.elements },
    })
    expect(isInstanceFault(expand(rows(limits.elements - 1), {}, parts))).toBe(false)
  })

  it(`counts the values a part made from data reads on each use toward the ${String(limits.body)} bytes`, () => {
    const inner = {
      definition: "inner",
      kind: "part",
      v: 1,
      props: { cards: cardsOf(limits.elements, keys(3_000, "d")) },
      root: { type: "frame", name: "Inner" },
    } as unknown as Definition
    const withInner: Parts = (name) => (name === "inner" ? inner : parts(name))
    const raw = {
      definition: "outer",
      kind: "block",
      v: 1,
      props: { rows: cardsOf(limits.elements) },
      root: { type: "frame", name: "Rows", children: [{ $repeat: "rows", key: ".", node: { $part: "inner" } }] },
    }
    const definition = readDefinition(raw, withInner) as Definition
    expect(expand(definition, { rows: keys(300, "r") }, withInner)).toEqual(tooLong)
  })
})
