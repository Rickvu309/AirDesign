import { definitionBytes, definitionLimits, limits, props } from "../model/index.js"
import { describe, expect, it } from "vitest"

import type { Definition, Layer, Parts } from "./definition.js"
import { expand } from "./expand.js"
import { readDefinition } from "./read-definition.js"
import { isInstanceFault } from "./refused.js"

const block = (slots: object, root: object, name = "probe", kind = "block") =>
  ({ definition: name, kind, v: 1, props: slots, root }) as unknown as Definition

const cards = {
  cards: {
    type: "list",
    of: { title: { type: "text", default: "Card" }, line: { type: "text", default: "" } },
    key: "title",
    default: [{ title: "Fast" }],
    most: 6,
  },
}
const cardRows = (node: object) =>
  block(cards, { type: "frame", name: "Cards", children: [{ $repeat: "cards", key: ".", node }] })
const given = (title: string) => ({ cards: [{ title: "Fast" }, { title: "Shared" }, { title }] })

describe("an expansion Doom's readers would refuse is refused as it expands", () => {
  it("names the caller's record when its key makes a layer name past 200 characters", () => {
    const definition = cardRows({ type: "frame", name: { $format: "Card {key}" } })
    expect(expand(definition, given("k".repeat(195)))).not.toHaveProperty("refused")
    expect(expand(definition, given("k".repeat(196)))).toEqual({
      refused: "props",
      field: "cards[2].title",
      expect: { code: "name", most: limits.name },
    })
  })

  it("names the definition when its own value makes a layer Doom refuses", () => {
    const definition = cardRows({ type: "frame", name: { $format: "Card {key}" }, props: { opacity: 5 } })
    expect(expand(definition, given("Safe"))).toEqual({
      refused: "definition",
      field: "root.children[0].node.props.opacity",
      expect: { code: "layer", prop: "opacity" },
    })
  })

  it("names the caller's field whose words become a text Doom refuses", () => {
    const text = { chars: { $item: "line" }, spans: [], paras: [{}], style: "body", resize: "height", alignV: "top" }
    const definition = cardRows({ type: "shape", name: { $format: "Line {key}" }, props: { text } })
    expect(expand(definition, { cards: [{ title: "Fast", line: "One\ntwo" }] })).toEqual({
      refused: "props",
      field: "cards[0].line",
      expect: { code: "layer", prop: "text" },
    })
  })

  it("refuses a prop no layer holds, and an origin a definition may not claim", () => {
    for (const prop of ["note", "origin"]) {
      const definition = block(
        {},
        { type: "frame", name: "Card", props: { [prop]: { block: "statement", props: {} } } },
      )
      expect(expand(definition)).toMatchObject({ refused: "definition", field: `root.props.${prop}` })
    }
  })

  it("leaves a binding to the host that resolves it, and refuses it where none does", () => {
    const definition = block({}, { type: "frame", name: "Card", props: { opacity: "{fade.half}" } })
    expect(expand(definition)).toEqual({
      refused: "definition",
      field: "root.props.opacity",
      expect: { code: "layer", prop: "opacity" },
    })
    const drawn = expand(definition, {}, undefined, (value) => (value === "{fade.half}" ? 0.5 : value))
    expect(drawn).toMatchObject({ layer: { props: { opacity: "{fade.half}" } } })
  })

  it("follows a value through a part made from data back to the caller's field", () => {
    const badge = block(
      { label: { type: "text", default: "New" } },
      { type: "frame", name: { $slot: "label" } },
      "badge",
      "part",
    )
    const outer = block(
      { title: { type: "text", default: "Beta" } },
      {
        type: "frame",
        name: "Card",
        children: [{ $part: "badge", props: { label: { $slot: "title" } } }],
      },
    )
    const parts: Parts = (name) => (name === "badge" ? badge : undefined)
    expect(expand(outer, { title: " " }, parts)).toEqual({
      refused: "props",
      field: "title",
      expect: { code: "filled" },
    })
    expect(
      expand(outer, {}, (name) =>
        name === "badge" ? { ...badge, root: { type: "frame", name: "B", props: { opacity: 2 } } } : undefined,
      ),
    ).toEqual({
      refused: "definition",
      field: "badge.root.props.opacity",
      expect: { code: "layer", prop: "opacity" },
    })
  })

  it("names the caller's field behind a prop a code part refuses", () => {
    const definition = cardRows({ $part: "card", props: { name: { $format: "Card {key}" } } })
    const card: Parts = (name) =>
      name === "card"
        ? (given) =>
            String(given.name).length > 12
              ? { refused: "props", field: "name", expect: { code: "name", most: 12 } }
              : ({ type: "frame", name: String(given.name) } satisfies Layer)
        : undefined
    expect(expand(definition, given("Seventeen"), card)).toEqual({
      refused: "props",
      field: "cards[2].title",
      expect: { code: "name", most: 12 },
    })
  })
})

describe(`a definition holds at most ${String(definitionLimits.bytes - 1)} bytes, as a deck entry does`, () => {
  const padded = (bytes: number) => {
    const raw = { definition: "deck/pad", kind: "part", v: 1, props: {}, root: { type: "frame", name: "Pad" } }
    const entry = (size: number) => ({ ...raw, block: { note: "x".repeat(size) } })
    return entry(bytes - definitionBytes(entry(0)))
  }

  it("reads and stores the same definitions, refusing one a byte past the cap at both", () => {
    for (const [bytes, fits] of [
      [definitionLimits.bytes - 1, true],
      [definitionLimits.bytes, false],
    ] as const) {
      const raw = padded(bytes)
      const stored = props.definitions.read({ "deck/pad@1": raw })
      expect("refused" in (stored as object)).toBe(!fits)
      expect(readDefinition(raw)).toEqual(
        fits ? raw : { refused: "definition", field: "", expect: { code: "bytes", most: definitionLimits.bytes - 1 } },
      )
    }
  })

  it("refuses a definition of shared nodes that would serialize past the cap before walking it", () => {
    let value: unknown = "x"
    for (let at = 0; at < 16; at += 1) value = { $match: "c", cases: { a: value, b: value } }
    const raw = block({ c: { type: "choice", options: ["a", "b"], default: "a" } }, { type: "frame", name: value })
    expect(readDefinition(raw)).toMatchObject({ refused: "definition", expect: { code: "bytes" } })
  })
})

describe("only a read definition expands", () => {
  it("reads a part the lookup hands over before expanding it", () => {
    const hostile = block({}, { type: "frame", name: { $format: 42 } }, "hostile", "part")
    const outer = block({}, { type: "frame", name: "Outer", children: [{ $part: "hostile" }] })
    const parts: Parts = (name) => (name === "hostile" ? hostile : undefined)
    expect(readDefinition(outer, parts)).toBe(outer)
    expect(expand(outer, {}, parts)).toMatchObject({ refused: "definition", field: "hostile.root.name.$format" })
    expect(expand(hostile)).toMatchObject({ refused: "definition", field: "root.name.$format" })
  })
})

describe("every repeated row keeps a key of its own", () => {
  it("refuses one list repeated twice in a definition", () => {
    const row = { $repeat: "cards", key: ".", node: { type: "shape", name: { $format: "Row {key}" } } }
    expect(readDefinition(block(cards, { type: "frame", name: "Rows", children: [row, row] }))).toEqual({
      refused: "definition",
      field: "root.children[1].$repeat",
      expect: { code: "distinct" },
    })
  })

  const keysOf = (layer: Layer): readonly string[] => [
    ...(layer.key === undefined ? [] : [layer.key]),
    ...(layer.children ?? []).flatMap(keysOf),
  ]
  const list = block(
    { items: { type: "list", of: { type: "text", default: "" }, default: ["a", "b"], most: 4 } },
    {
      type: "frame",
      name: "List",
      children: [{ $repeat: "items", key: ".", node: { type: "shape", name: { $format: "Item {key}" } } }],
    },
    "list",
    "part",
  )
  const parts: Parts = (name) => (name === "list" ? list : undefined)

  it("keys a part's rows by where the part sits, so a part placed twice or in every row keeps them apart", () => {
    const twice = block({}, { type: "frame", name: "Two", children: [{ $part: "list" }, { $part: "list" }] })
    const nested = cardRows({ $part: "list" })
    for (const [definition, count] of [
      [twice, 4],
      [nested, 6],
    ] as const) {
      const drawn = expand(definition, definition === nested ? given("Safe") : {}, parts)
      if (isInstanceFault(drawn)) throw new Error(JSON.stringify(drawn))
      const keys = keysOf(drawn.layer).filter((key) => key.includes("items:"))
      expect(keys).toHaveLength(count)
      expect(new Set(keys).size).toBe(count)
    }
  })

  it("keeps a row's key when the rows around it change", () => {
    const nested = cardRows({ $part: "list" })
    const keyOfShared = (titles: readonly string[]) => {
      const drawn = expand(nested, { cards: titles.map((title) => ({ title })) }, parts)
      if (isInstanceFault(drawn)) throw new Error(JSON.stringify(drawn))
      return keysOf(drawn.layer).filter((key) => key.startsWith("cards:Shared/"))
    }
    const before = keyOfShared(["Fast", "Shared"])
    expect(keyOfShared(["New", "Fast", "Shared"])).toEqual(before)
    expect(keyOfShared(["Shared", "Fast"])).toEqual(before)
    expect(keyOfShared(["Shared"])).toEqual(before)
  })
})
