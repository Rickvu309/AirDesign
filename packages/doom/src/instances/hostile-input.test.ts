import { definitionBytes, definitionLimits, isRefusal, limits, props } from "../model/index.js"
import { describe, expect, it } from "vitest"

import type { Definition, Layer, Parts } from "./definition.js"
import { expand } from "./expand.js"
import { readDefinition } from "./read-definition.js"
import { isInstanceFault, unsafe } from "./refused.js"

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

  it("leaves a token to the host that resolves it, and refuses it as a token where none does", () => {
    const definition = block({}, { type: "frame", name: "Card", props: { opacity: "{fade.half}" } })
    expect(expand(definition)).toEqual({
      refused: "definition",
      field: "root.props.opacity",
      expect: { code: "token" },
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
    const wrapped = (name: string) => ({ type: "frame", name, children: [{ $part: "list" }] })
    const twice = block({}, { type: "frame", name: "Two", children: [wrapped("A"), wrapped("B")] })
    const nested = cardRows({ type: "frame", name: { $format: "Card {key}" }, children: [{ $part: "list" }] })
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
    const nested = cardRows({ type: "frame", name: { $format: "Card {key}" }, children: [{ $part: "list" }] })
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

describe("what expand accepts, Doom places and redraws: the five the review found", () => {
  const box = { x: 0, y: 0, w: 400, h: 200, rotation: 0, flipH: false, flipV: false }
  const card = (children: readonly object[], slots: object = {}) =>
    block(slots, { type: "frame", name: "Card", props: { box }, children }, "deck/card")

  it("refuses a shape holding children as the definition's, at read", () => {
    const raw = card([{ type: "shape", name: "S", children: [{ type: "shape", name: "In" }] }])
    expect(readDefinition(raw)).toEqual({
      refused: "definition",
      field: "root.children[0].type",
      expect: { code: "one-of", options: ["frame"] },
    })
    const dot = block({}, { type: "shape", name: "Dot" }, "dot", "part")
    const holding = card([{ $part: "dot", children: [{ type: "shape", name: "Tail" }] }])
    expect(readDefinition(holding, (name) => (name === "dot" ? dot : undefined))).toEqual({
      refused: "definition",
      field: "dot.root.type",
      expect: { code: "one-of", options: ["frame"] },
    })
  })

  it("refuses sibling layers that share a name, blaming whoever chose the name", () => {
    expect(
      readDefinition(
        card([
          { type: "shape", name: "A" },
          { type: "shape", name: "A" },
        ]),
      ),
    ).toEqual({
      refused: "definition",
      field: "root.children[1].name",
      expect: { code: "same-name", same: "root.children[0].name" },
    })
    const row = (name: unknown) => card([{ $repeat: "cards", key: ".", node: { type: "shape", name } }], cards)
    expect(readDefinition(row("Row"))).toEqual({
      refused: "definition",
      field: "root.children[0].node.name",
      expect: { code: "key-in-name" },
    })
    expect(
      expand(row({ $item: "line" }), {
        cards: [
          { title: "A", line: "Same" },
          { title: "B", line: "Same" },
        ],
      }),
    ).toEqual({
      refused: "props",
      field: "cards[1].line",
      expect: { code: "same-name", same: "cards[0].line" },
    })
    expect(
      expand(row({ $item: "line" }), {
        cards: [
          { title: "A", line: "One" },
          { title: "B", line: "Two" },
        ],
      }),
    ).not.toHaveProperty("refused")
  })

  it("refuses a block whose root is not a frame, since only a frame holds the block's origin", () => {
    const raw = block({}, { type: "shape", name: "Dot", props: { box } }, "deck/rs")
    expect(readDefinition(raw)).toEqual({
      refused: "definition",
      field: "root.type",
      expect: { code: "one-of", options: ["frame"] },
    })
  })

  it("refuses a control character or lone surrogate wherever the caller or the definition puts it", () => {
    const extra = card([], { extra: { type: "text", default: "x" }, ...cards })
    for (const bad of ["a\u0001b", "a\ud800b"])
      expect(expand(extra, { extra: bad })).toEqual({ refused: "props", field: "extra", expect: { code: "safe-text" } })
    expect(expand(extra, { cards: [{ title: "a\ud800b" }] })).toEqual({
      refused: "props",
      field: "cards[0].title",
      expect: { code: "safe-text" },
    })
    expect(readDefinition(card([], { extra: { type: "text", default: "a\u0001b" } }))).toEqual({
      refused: "definition",
      field: "props.extra.default",
      expect: { code: "safe-text" },
    })
  })

  it(`refuses props whose stored origin would reach ${String(limits.row)} bytes, counting what the deck stores`, () => {
    const seven = Object.fromEntries(
      Array.from({ length: 7 }, (_, at) => [`t${String(at)}`, { type: "text", default: "d".repeat(7_800) }]),
    )
    const raw = card([], { ...seven, l: { type: "list", of: { type: "text", default: "" }, default: [], most: 5_000 } })
    const items = Array.from({ length: 4_999 }, (_, at) => `item ${String(at).padStart(4, "0")}`)
    const stored = {
      block: "deck/card",
      v: 1,
      props: { ...Object.fromEntries(Object.keys(seven).map((key) => [key, "d".repeat(7_800)])), l: items },
    }
    const size = JSON.stringify(stored).length
    expect(expand(raw, { l: items })).toEqual({
      refused: "props",
      field: "",
      expect: { code: "stored", most: limits.row - 1, size },
    })
    expect(expand(raw, { l: items.slice(0, 500) })).not.toHaveProperty("refused")
    const quoted = card(
      [],
      Object.fromEntries(
        Array.from({ length: 5 }, (_, at) => [`q${String(at)}`, { type: "text", default: '"'.repeat(7_000) }]),
      ),
    )
    expect(readDefinition(quoted)).toMatchObject({ refused: "definition", field: "props", expect: { code: "stored" } })
  })

  it("fills a default record's missing fields before a row reads them", () => {
    const raw = card(
      [
        {
          $repeat: "cards",
          key: ".",
          node: {
            type: "shape",
            name: { $format: "{key} {n}" },
            props: {
              text: {
                chars: { $item: "line" },
                spans: [],
                paras: [{}],
                style: "body",
                resize: "height",
                alignV: "top",
              },
            },
          },
        },
      ],
      cards,
    )
    expect(expand(raw)).toMatchObject({ props: { cards: [{ title: "Fast", line: "" }] } })
  })

  it("takes back the props it expanded, so a placed block can always redraw", () => {
    const definition = block(
      {
        note: { type: "text", default: "" },
        rows: { type: "list", of: { k: { type: "text", default: "" } }, key: "k", default: [], most: 5_000 },
      },
      { type: "frame", name: "Card" },
    )
    const rows = Array.from({ length: 4_681 }, (_, at) => ({ k: String(at).padStart(4, "0") }))
    const drawn = expand(definition, { rows })
    if (isInstanceFault(drawn)) throw new Error(JSON.stringify(drawn))
    expect(expand(definition, drawn.props)).not.toHaveProperty("refused")
  })

  it("refuses rows whose keys would meet in one tree, naming the caller's record", () => {
    const definition = block(
      {
        rows: { type: "list", of: { k: { type: "text", default: "" } }, key: "k", default: [], most: 9 },
        inner: { type: "list", of: { type: "text", default: "" }, default: ["Y"], most: 9 },
      },
      {
        type: "frame",
        name: "Card",
        children: [
          {
            $repeat: "rows",
            key: ".",
            node: {
              type: "frame",
              name: { $item: "k" },
              children: [{ $repeat: "inner", key: ".", node: { type: "frame", name: { $format: "I {key}" } } }],
            },
          },
        ],
      },
    )
    expect(expand(definition, { rows: [{ k: "X" }, { k: "X/inner:Y" }] })).toEqual({
      refused: "props",
      field: "rows[1]",
      expect: { code: "distinct" },
    })
    expect(expand(definition, { rows: [{ k: "X/inner:Y" }, { k: "X" }] })).toMatchObject({ field: "rows[0]" })
    expect(expand(definition, { rows: [{ k: "X" }, { k: "Z" }] })).not.toHaveProperty("refused")
  })

  it("refuses the same characters Doom's readers refuse", () => {
    const differ: string[] = []
    for (let code = 0; code <= 0xffff; code += 1) {
      const each = String.fromCharCode(code)
      for (const text of [`a${each}b`, `a${each}\udc00b`, `a\ud800${each}b`])
        if (unsafe(text) !== isRefusal(props.name.read(text))) differ.push(text)
    }
    expect(differ).toEqual([])
  })
})
