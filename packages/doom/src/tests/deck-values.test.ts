import { describe, expect, it } from "vitest"
import {
  type Doom,
  type Write,
  applyEdit,
  deckNode,
  emptyDoom,
  liveClone,
  isRefusal,
  propOf,
  props,
  readFold,
  readStoredNode,
  revsToJson,
  rev,
} from "../index.js"
import { measureWith } from "../index.js"
import { noPlaceholders, redactDeck } from "../redact/index.js"
import { seededDraw, testVocabulary } from "../testing/placeholder-vocabulary.js"
import { rules } from "../testing/problem-rules.js"
import { changingWrites, foldToJson } from "../model/index.js"
import { invert } from "../testing/index.js"
import { ids, once, person, sampleDeck } from "../testing/sample-deck.js"

const wire = (value: unknown): unknown => JSON.parse(JSON.stringify(value))

const cell = (name: string, value: unknown): Write => ({ node: ids.deck, prop: `values.${name}` as never, value })

const valuing = (doom: Doom, writes: readonly Write[]) =>
  applyEdit(doom, { once: once(), author: person, writes, rev: rev(doom.rev + 1) })

function valued(doom: Doom, writes: readonly Write[]): Doom {
  const landed = valuing(doom, writes)
  if (isRefusal(landed)) throw new Error(`refused ${JSON.stringify(landed)}`)
  return landed
}

function stored(values: unknown) {
  const fold = wire(foldToJson(sampleDeck())) as { nodes: Record<string, object>; revs: Record<string, object> }
  const deck = { ...fold.nodes[ids.deck], values }
  return {
    tab: () => readFold(wire({ ...fold, nodes: { ...fold.nodes, [ids.deck]: deck } })),
    server: () => readStoredNode(ids.deck, wire(deck), fold.revs[ids.deck]),
    entry: () => props.values.read(wire(values)),
  }
}

const many = (count: number) => Object.fromEntries(Array.from({ length: count }, (_, at) => [`radius.r${at}`, 4]))

describe("a deck's own values", () => {
  it("opens a deck holding values in the tab and on the server, and writes them back as they were", () => {
    const doom = valued(sampleDeck(), [
      cell("radius.card", 14),
      cell("gap.group", 32),
      cell("color.series.1", "accent2"),
    ])
    const read = readFold(wire(foldToJson(doom)))
    expect(propOf(read?.nodes.get(ids.deck), "values")).toEqual({
      "radius.card": 14,
      "gap.group": 32,
      "color.series.1": "accent2",
    })
    expect(read?.revs.get(ids.deck)?.get("values.radius.card" as never)).toBe(doom.rev)
    expect(wire(foldToJson(read!))).toEqual(wire(foldToJson(doom)))
    const row = wire(foldToJson(doom)) as { nodes: Record<string, unknown>; revs: Record<string, unknown> }
    expect(readStoredNode(ids.deck, row.nodes[ids.deck], row.revs[ids.deck])?.node).toMatchObject({
      values: { "radius.card": 14 },
    })
  })

  it("lands a value cell on every path, and refuses a whole map and a cell on any layer but the deck", () => {
    const doom = sampleDeck()
    expect(propOf(valued(doom, [cell("radius.card", 14)]).nodes.get(ids.deck), "values")).toEqual({
      "radius.card": 14,
    })
    expect(valuing(doom, [{ node: ids.deck, prop: "values", value: { "radius.card": 14 } }])).toMatchObject({
      refused: "shape",
    })
    expect(valuing(doom, [{ ...cell("radius.card", 14), node: ids.slide }])).toMatchObject({ refused: "shape" })
  })

  it("refuses a width or height of zero or less, where a bound box could not hold it, and keeps other layout values free", () => {
    for (const [name, value] of [
      ["layout.slide.w", -100],
      ["layout.region.body.w", 0],
      ["layout.region.headToHead.h", -1],
    ] as const) {
      expect(valuing(sampleDeck(), [cell(name, value)]), name).toMatchObject({ refused: "shape" })
      expect(stored({ [name]: value }).tab(), name).toBeUndefined()
    }
    const free = valued(sampleDeck(), [cell("layout.region.body.w", 1200), cell("layout.region.chart.offset", -4)])
    expect(propOf(free.nodes.get(ids.deck), "values")).toEqual({
      "layout.region.body.w": 1200,
      "layout.region.chart.offset": -4,
    })
  })

  it("refuses a value past the map's byte cap, naming the cell", () => {
    const series = (at: number) =>
      cell(
        `chart.big${String(at)}`,
        Array.from({ length: 32 }, () => 12345.678),
      )
    const full = valued(
      sampleDeck(),
      Array.from({ length: 40 }, (_, at) => series(at)),
    )
    expect(JSON.stringify(propOf(full.nodes.get(ids.deck), "values")).length).toBeLessThanOrEqual(16_384)
    const over = Array.from({ length: 10 }, (_, at) => series(40 + at))
    expect(valuing(full, over)).toMatchObject({ refused: "limit", prop: expect.stringMatching(/^values\.chart\.big/) })
  })

  it.each([
    ["a name that is no variable", "foo.bar", 4],
    ["a bare group", "radius", 4],
    ["an old name", "accent1", "accent2"],
    ["a theme colour", "color.palette.accent1", "accent2"],
    ["a theme font", "font.heading", "Inter"],
    ["a text style", "text.body", 12],
    ["a shadow", "shadow.card", 12],
    ["__proto__", "__proto__", 4],
    ["constructor", "constructor.x", 4],
    ["a colour that is not a colour", "color.series.7", "blue-ish"],
    ["a number for a colour", "color.series.7", 12],
    ["a million", "space.100", 1_000_000],
    ["a negative size", "radius.card", -5],
    ["a negative gap", "gap.group", -1],
    ["text for a size", "radius.card", "12px"],
    ["a list for a size", "radius.card", [1, 2]],
    ["an alias", "radius.card", "{radius.large}"],
    ["a name of 81 characters", `radius.${"a".repeat(74)}`, 4],
  ])("refuses %s in a stored map, naming the entry, in the tab and on the server", (_, name, value) => {
    const map = JSON.parse(`{${JSON.stringify(name)}: ${JSON.stringify(value)}}`) as Record<string, unknown>
    const read = stored(map)
    expect(read.entry()).toMatchObject({ refused: "shape", field: name })
    expect(read.tab()).toBeUndefined()
    expect(read.server()).toBeUndefined()
    expect(valuing(sampleDeck(), [cell(name, value)])).toMatchObject({ refused: "shape" })
  })

  it("refuses NaN, an empty map and a list", () => {
    expect(props.values.read({ "radius.card": Number.NaN })).toMatchObject({ refused: "shape", field: "radius.card" })
    expect(stored({}).tab()).toBeUndefined()
    expect(stored([4]).tab()).toBeUndefined()
    expect(stored({}).server()).toBeUndefined()
  })

  it("holds 256 names and refuses the 257th, in a stored map and as a write", () => {
    expect(stored(many(256)).tab()).toBeDefined()
    expect(stored(many(257)).entry()).toMatchObject({ refused: "limit", field: "radius.r256" })
    expect(stored(many(257)).tab()).toBeUndefined()
    expect(stored(many(257)).server()).toBeUndefined()
    const full = valued(
      sampleDeck(),
      Object.entries(many(256)).map(([name, value]) => cell(name, value)),
    )
    expect(valuing(full, [cell("radius.extra", 4)])).toMatchObject({ refused: "limit", prop: "values.radius.extra" })
    expect(valuing(full, [cell("radius.r0", 6)])).not.toMatchObject({ refused: expect.anything() })
  })

  it("refuses a map of a megabyte at the first name past the cap", () => {
    const huge = many(60_000)
    expect(JSON.stringify(huge).length).toBeGreaterThan(1_000_000)
    expect(stored(huge).entry()).toMatchObject({ refused: "limit", field: "radius.r256" })
    expect(stored(huge).tab()).toBeUndefined()
    expect(stored({ "chart.big": Array.from({ length: 200_000 }, () => 1) }).entry()).toMatchObject({
      refused: "shape",
      field: "chart.big",
    })
  })

  it("lets a deck add its own name in a category, takes null as clearing a name, and drops the map when empty", () => {
    const doom = valued(sampleDeck(), [cell("radius.brand", 10), cell("radius.card", 14)])
    expect(propOf(doom.nodes.get(ids.deck), "values")).toEqual({ "radius.brand": 10, "radius.card": 14 })
    const one = valued(doom, [cell("radius.brand", null)])
    expect(propOf(one.nodes.get(ids.deck), "values")).toEqual({ "radius.card": 14 })
    const none = valued(one, [cell("radius.card", null)])
    expect(propOf(none.nodes.get(ids.deck), "values")).toBeUndefined()
    expect(revsToJson(none.revs.get(ids.deck))).toMatchObject({ "values.radius.card": none.rev })
  })

  it("leaves out a write of the value a deck already holds, and undoes a value back to what the deck held", () => {
    const doom = valued(sampleDeck(), [cell("radius.card", 14)])
    expect(changingWrites(doom, [cell("radius.card", 14)])).toEqual([])
    const writes = [cell("radius.card", 20), cell("gap.group", 32)]
    const after = valued(doom, writes)
    const back = invert(doom, after, { once: "step", author: person, writes, rev: after.rev })
    expect(back.map(({ node, prop, value }) => ({ node, prop, value }))).toEqual([
      cell("radius.card", 14),
      cell("gap.group", null),
    ])
    expect(propOf(valued(after, back).nodes.get(ids.deck), "values")).toEqual({ "radius.card": 14 })
  })

  it("keeps the deck's values in a template made from it, and clones them as cells a fresh deck lands", () => {
    const doom = valued(sampleDeck(), [cell("radius.card", 14)])
    const { doom: redacted } = redactDeck(doom, noPlaceholders, {
      keepImages: false,
      measure: measureWith({}),
      rules,
      once: "template",
      author: { kind: "person", id: "template" },
      vocabulary: testVocabulary,
      draw: seededDraw(7),
      variables: new Set<string>(),
      fonts: { served: () => true, fallback: { heading: "Inter", body: "Inter" } },
    })
    const deck = [...redacted.nodes.values()].find((node) => node.type === "deck")
    expect(propOf(deck, "values")).toEqual({ "radius.card": 14 })
    const cloned = applyEdit(emptyDoom, { ...liveClone(redacted), rev: rev(1) })
    if (isRefusal(cloned)) throw new Error(JSON.stringify(cloned))
    expect(propOf(deckNode(cloned), "values")).toEqual({ "radius.card": 14 })
  })
})
