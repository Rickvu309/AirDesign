import { limits } from "../model/index.js"
import { describe, expect, it } from "vitest"

import { type Definition, instanceLimits, type Layer } from "./definition.js"
import { type Expanded, expand } from "./expand.js"
import { readDefinition } from "./read-definition.js"
import { isInstanceFault } from "./refused.js"
import { definitions, parts, partsWith, prototypeTrees, resolve } from "./testing/definitions.js"

function expanded(definition: Definition, given: object = {}, lookup = parts): Expanded {
  const result = expand(definition, given, lookup, resolve)
  if (isInstanceFault(result)) throw new Error(JSON.stringify(result))
  return result
}

const layersOf = (layer: Layer): readonly Layer[] => [layer, ...(layer.children ?? []).flatMap(layersOf)]

describe("the prototype's ten definitions", () => {
  it.each(Object.keys(definitions))("%s reads as a definition", (name) => {
    expect(readDefinition(definitions[name], parts)).toBe(definitions[name])
  })

  const cases = Object.entries(prototypeTrees).flatMap(([name, drawn]) =>
    drawn.map(({ given, tree }) => [name, given, tree] as const),
  )

  it.each(cases)("%s expands as the prototype drew it, given %j", (name, given, tree) => {
    const want = layersOf(tree)
    const got = layersOf(expanded(definitions[name]!, given).layer)
    expect(got.map((layer) => layer.name)).toEqual(want.map((layer) => layer.name))
    got.forEach((layer, index) => expect(layer).toEqual(want[index]))
  })

  it("gives every slot its value after defaults, for the caller's origin", () => {
    expect(expanded(definitions.statement!, { statement: "We need $20M" }).props).toEqual({
      kicker: "The ask",
      statement: "We need $20M",
      support: "Payback in 26 months at today's Nordic store margins",
    })
  })

  it("keys each repeated row by its item", () => {
    const strip = expanded(definitions["kit-logo-strip"]!, { logos: ["Acme", "Globex"] }).layer
    expect(strip.children?.map((row) => [row.key, row.name])).toEqual([
      ["logos:Acme", "Cell 1"],
      ["logos:Globex", "Cell 2"],
    ])
  })
})

describe("slot values", () => {
  it.each([
    ["hero-picture", { headline: " " }, "headline", { code: "filled" }],
    ["hero-picture", { headline: "Two\nlines" }, "headline", { code: "one-line" }],
    ["hero-picture", { side: "left" }, "side", { code: "one-of", options: ["bottom", "top"] }],
    ["hero-picture", { title: "x" }, "title", { code: "one-of", options: ["picture", "kicker", "headline", "side"] }],
    [
      "kit-logo-strip",
      { logos: Array.from({ length: 7 }, (_, at) => `Logo ${String(at)}`) },
      "logos",
      { code: "list", least: 0, most: 6 },
    ],
    ["kit-logo-strip", { logos: ["Acme", 3] }, "logos[1]", { code: "text" }],
    ["kit-logo-strip", { logos: ["Acme", "Globex", "Acme"] }, "logos[2]", { code: "distinct" }],
    ["picture-with-caption", { caption: "" }, "caption", { code: "filled" }],
  ])("refuses %s given %j", (name, given, field, wanted) => {
    expect(expand(definitions[name]!, given, parts, resolve)).toEqual({ refused: "props", field, expect: wanted })
  })

  const limited: Definition = {
    definition: "limited",
    kind: "piece",
    v: 1,
    props: {
      title: { type: "text", default: "Short title", words: 3 },
      steps: { type: "list", of: { type: "text", default: "" }, default: ["One", "Two"], least: 2, most: 4 },
    },
    root: { type: "frame", name: { $slot: "title" } },
  }

  it.each([
    [{ title: "A title of five words" }, "title", { code: "words", most: 3 }],
    [{ steps: ["One"] }, "steps", { code: "list", least: 2, most: 4 }],
  ])("holds a slot's limits: %j", (given, field, wanted) => {
    expect(readDefinition(limited)).toBe(limited)
    expect(expand(limited, given)).toEqual({ refused: "props", field, expect: wanted })
  })
})

describe("variants", () => {
  const quote: Definition = {
    definition: "quote",
    kind: "block",
    v: 1,
    props: {
      mode: { type: "choice", options: ["plain", "loud"], default: "plain" },
      words: { type: "text", default: "Ship it" },
      by: { type: "text", default: "" },
    },
    variants: { mode: { loud: { words: "SHIP IT", by: "The owner" } } },
    root: { type: "frame", name: { $match: "mode", cases: { plain: { $slot: "words" }, loud: { $slot: "by" } } } },
  }

  it("fills a variant's preset when its choice slot selects it, and given values win", () => {
    expect(readDefinition(quote)).toBe(quote)
    expect(expanded(quote, { mode: "loud" }).props).toEqual({ mode: "loud", words: "SHIP IT", by: "The owner" })
    expect(expanded(quote, { mode: "loud", by: "The team" }).layer.name).toBe("The team")
    expect(expanded(quote).props).toEqual({ mode: "plain", words: "Ship it", by: "" })
  })
})

describe("parts drawn from definitions", () => {
  const badge: Definition = {
    definition: "badge",
    kind: "part",
    v: 1,
    props: { label: { type: "text", default: "New" } },
    root: {
      type: "frame",
      name: { $slot: "label" },
      children: [{ type: "shape", name: "Dot" }],
    },
  }
  const card: Definition = {
    definition: "card-with-badge",
    kind: "block",
    v: 1,
    props: { label: { type: "text", default: "Beta" } },
    root: {
      type: "frame",
      name: "Card",
      children: [
        {
          $part: "badge",
          props: { label: { $slot: "label" } },
          place: { sizing: { w: "hug", h: "hug" } },
          children: [{ type: "shape", name: "Tail" }],
        },
      ],
    },
  }

  it("expands a part's definition with its props, its place on the root and the node's children after its own", () => {
    const lookup = partsWith({ badge })
    expect(readDefinition(card, lookup)).toBe(card)
    expect(expanded(card, {}, lookup).layer).toEqual({
      type: "frame",
      name: "Card",
      children: [
        {
          type: "frame",
          name: "Beta",
          props: { sizing: { w: "hug", h: "hug" } },
          children: [
            { type: "shape", name: "Dot" },
            { type: "shape", name: "Tail" },
          ],
        },
      ],
    })
  })

  it("refuses a part the lookup no longer holds when it expands", () => {
    expect(expand(card, {}, parts)).toEqual({
      refused: "definition",
      field: "root.children[0].$part",
      expect: { code: "known-part" },
    })
  })
})

describe("hostile definitions", () => {
  const listed = (node: unknown): Definition =>
    ({
      definition: "listed",
      kind: "block",
      v: 1,
      props: { items: { type: "list", of: { type: "text", default: "" }, default: [], most: limits.elements } },
      root: { type: "frame", name: "List", children: [{ $repeat: "items", key: ".", node }] },
    }) as Definition
  const items = (count: number) => Array.from({ length: count }, (_, at) => `Item ${String(at)}`)

  it("writes an item as it is where a format names its key", () => {
    const definition = listed({ type: "shape", name: { $format: "{n}. {key}" } })
    expect(readDefinition(definition)).toBe(definition)
    expect(expanded(definition, { items: ["$&", "$`$'"] }).layer.children?.map((each) => each.name)).toEqual([
      "1. $&",
      "2. $`$'",
    ])
  })

  it(`refuses a repeat that would copy more than ${String(limits.body)} bytes of props`, () => {
    const definition = listed({ $part: "card", props: { name: { $item: true }, note: "x".repeat(1_000) } })
    expect(readDefinition(definition, parts)).toBe(definition)
    expect(expand(definition, { items: items(1_000) }, parts)).toEqual({
      refused: "definition",
      field: "root",
      expect: { code: "bytes", most: limits.body },
    })
  })

  it("refuses a text slot copied past the byte limit", () => {
    const definition = listed({ type: "shape", name: { $item: true }, props: { text: { $item: true } } })
    const long = (at: number) => `${String(at)} ${"x".repeat(100_000)}`
    expect(expand(definition, { items: Array.from({ length: 10 }, (_, at) => long(at)) })).toMatchObject({
      expect: { code: "bytes" },
    })
  })

  it(`counts the layers a code part draws toward the ${String(limits.elements)}`, () => {
    const crowd: Definition = { definition: "crowd", kind: "block", v: 1, props: {}, root: { $part: "crowd" } }
    const drawsMany = () => ({
      type: "frame" as const,
      name: "Crowd",
      children: Array.from({ length: limits.elements }, () => ({ type: "shape" as const, name: "Dot" })),
    })
    expect(expand(crowd, {}, (name) => (name === "crowd" ? drawsMany : undefined))).toEqual({
      refused: "definition",
      field: "root",
      expect: { code: "size", most: limits.elements },
    })
  })

  it(`refuses a chain of parts longer than ${String(instanceLimits.depth)} without overflowing the stack`, () => {
    const link = (at: number): Definition => ({
      definition: `c${String(at)}`,
      kind: "part",
      v: 1,
      props: {},
      root: at === 20_000 ? { type: "frame", name: "End" } : { $part: `c${String(at + 1)}` },
    })
    expect(expand(link(0), {}, (name) => link(Number(name.slice(1))))).toEqual({
      refused: "definition",
      field: "root.$part",
      expect: { code: "depth", most: instanceLimits.depth },
    })
  })
})

describe("$when isNot", () => {
  const banner: Definition = {
    definition: "banner",
    kind: "block",
    v: 1,
    props: {
      kicker: { type: "text", default: "" },
      tone: { type: "choice", options: ["calm", "loud"], default: "calm" },
    },
    root: {
      type: "frame",
      name: "Banner",
      children: [
        { type: "shape", name: "Kicker", $when: { slot: "kicker", isNot: "" } },
        { type: "shape", name: "Quiet", $when: { slot: "tone", isNot: "loud" } },
      ],
    },
  }

  const drawn = (given: object) => expanded(banner, given).layer.children?.map((layer) => layer.name)

  it("reads as a definition", () => {
    expect(readDefinition(banner)).toBe(banner)
  })

  it.each([
    [{ kicker: "" }, []],
    [{ kicker: "  " }, ["Kicker"]],
    [{ kicker: "The ask" }, ["Kicker"]],
  ])("on a text slot draws only when the value differs, given %j", (given, want) => {
    expect(drawn({ ...given, tone: "loud" })).toEqual(want)
  })

  it.each([
    ["calm", ["Quiet"]],
    ["loud", []],
  ])("on a choice slot draws only when the value differs, given %s", (tone, want) => {
    expect(drawn({ tone })).toEqual(want)
  })
})
