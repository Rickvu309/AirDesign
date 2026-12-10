import { describe, expect, it } from "vitest"
import {
  type Doom,
  type NodeId,
  type Write,
  applyEdit,
  duplicateWrites,
  emptyDoom,
  isRefusal,
  liveClone,
  pasteWrites,
  propOf,
  props,
  readEdit,
  readFold,
  readStoredNode,
  resolveSlide,
  rev,
  slideClone,
  slideKeyText,
  storedShape,
} from "../index.js"
import { measureWith } from "../index.js"
import { noPlaceholders, redactDeck } from "../redact/index.js"
import { seededDraw, testVocabulary } from "../testing/placeholder-vocabulary.js"
import { rules } from "../testing/problem-rules.js"
import { changingWrites, foldToJson } from "../model/index.js"
import { invert } from "../testing/index.js"
import { box, ids, land, once, person, sampleDeck } from "../testing/sample-deck.js"

type FoldJson = { rev: number; nodes: Record<string, Record<string, unknown>>; revs: Record<string, object> }

const wire = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

const mark = (node: NodeId, field: string, value: unknown = true): Write => ({
  node,
  prop: `hand.${field}` as never,
  value,
})

const marking = (doom: Doom, writes: readonly Write[]) =>
  applyEdit(doom, { once: once(), author: person, writes, rev: rev(doom.rev + 1) })

function marked(doom: Doom, writes: readonly Write[]): Doom {
  const landed = marking(doom, writes)
  if (isRefusal(landed)) throw new Error(`refused ${JSON.stringify(landed)}`)
  return landed
}

function carrying(hand: unknown, node: NodeId = ids.title): FoldJson {
  const fold = wire(foldToJson(sampleDeck())) as FoldJson
  const fields = typeof hand === "object" && hand !== null && !Array.isArray(hand) ? Object.keys(hand) : []
  const cells = Object.fromEntries(fields.map((field) => [`hand.${field}`, fold.rev]))
  return {
    ...fold,
    nodes: { ...fold.nodes, [node]: { ...fold.nodes[node], hand } },
    revs: { ...fold.revs, [node]: { ...fold.revs[node], ...cells } },
  }
}

function stored(hand: unknown, node: NodeId = ids.title) {
  const fold = carrying(hand, node)
  return {
    tab: () => readFold(wire(fold)),
    server: () => readStoredNode(node, wire(fold.nodes[node]), wire(fold.revs[node])),
    entry: () => props.hand.read(wire(hand)),
  }
}

const marks = {
  block: true,
  fills: true,
  "box.x": true,
  "text.chars": true,
  "text.spans": true,
  opacity: true,
} as const

const markWrites = (doom: Doom): readonly Write[] =>
  [...doom.nodes.keys()].flatMap((node) =>
    Object.keys(propOf(doom.nodes.get(node), "hand") ?? {}).map((field) => mark(node, field)),
  )

const handOf = (doom: Doom, node: NodeId) => propOf(doom.nodes.get(node), "hand")

const anyMarks = (doom: Doom): boolean => [...doom.nodes.values()].some((node) => propOf(node, "hand") !== undefined)

describe("marks of fields set by hand", () => {
  it("opens a deck whose layers carry marks, in the tab and on the server, and writes it back byte for byte", () => {
    const fold = carrying(marks)
    const read = readFold(wire(fold))
    expect(read).toBeDefined()
    expect(handOf(read!, ids.title)).toEqual(marks)
    expect(read!.revs.get(ids.title)?.get("hand.fills" as never)).toBe(fold.rev)
    expect(JSON.stringify(foldToJson(read!))).toBe(JSON.stringify(fold))
    expect(readStoredNode(ids.title, wire(fold.nodes[ids.title]), wire(fold.revs[ids.title]))?.node).toMatchObject({
      hand: marks,
    })
    expect(stored({ block: true }, ids.card).tab()).toBeDefined()
  })

  it("keeps a deck without marks byte for byte through a fold round trip", () => {
    const json = JSON.stringify(foldToJson(sampleDeck()))
    expect(JSON.stringify(foldToJson(readFold(JSON.parse(json))!))).toBe(json)
  })

  it.each([
    ["a field no mark keeps", { radius: true }],
    ["a field inside a box that boxes lack", { "box.z": true }],
    ["a whole box", { box: true }],
    ["a field inside text that text lacks", { "text.bold": true }],
    ["a field inside fills", { "fills.0": true }],
    ["a mark on a mark", { "hand.fills": true }],
    ["__proto__", JSON.parse('{"__proto__": true}') as unknown],
    ["false", { fills: false }],
    ["a number", { fills: 1 }],
    ["text for true", { fills: "true" }],
    ["null", { fills: null }],
    ["an object", { fills: {} }],
  ])("refuses %s in a stored map, naming the field, in the tab and on the server", (_, hand) => {
    const read = stored(hand)
    expect(read.entry()).toMatchObject({ refused: "shape", field: Object.keys(hand as object)[0] })
    expect(read.tab()).toBeUndefined()
    expect(read.server()).toBeUndefined()
  })

  it("opens a deck holding any mark format 4 reads, in its map, its revision and a logged edit, whatever later code keeps by hand", () => {
    const fourth = [
      ...["absolute", "block", "cell", "fills", "graph", "hidden", "locked", "name", "plot", "sizing", "strokes"],
      ...["box.flipH", "box.flipV", "box.h", "box.rotation", "box.w", "box.x", "box.y"],
      ...["text.alignV", "text.chars", "text.fontRole", "text.language", "text.overflow", "text.padding"],
      ...["text.paras", "text.resize", "text.spans", "text.style", "text.wrap"],
    ]
    const doom = sampleDeck()
    for (const field of fourth) {
      expect(stored({ [field]: true }).tab(), field).toBeDefined()
      expect(stored({ [field]: true }).server(), field).toBeDefined()
      expect(
        readEdit(wire({ once: "x", author: person, writes: [mark(ids.title, field)] }), doom),
        field,
      ).not.toMatchObject({
        refused: expect.anything(),
      })
    }
    expect(stored(Object.fromEntries(fourth.map((field) => [field, true]))).tab()).toBeDefined()
  })

  it("opens a deck holding the opacity mark format 6 reads, in its map, its revision and a logged edit, and lands one", () => {
    expect(stored({ opacity: true }).tab()).toBeDefined()
    expect(stored({ opacity: true }).server()).toBeDefined()
    expect(stored({ opacity: true, fills: true }).entry()).toEqual({ opacity: true, fills: true })
    const doom = sampleDeck()
    expect(readEdit(wire({ once: "x", author: person, writes: [mark(ids.title, "opacity")] }), doom)).not.toMatchObject(
      {
        refused: expect.anything(),
      },
    )
    expect(handOf(marked(doom, [mark(ids.title, "opacity")]), ids.title)).toEqual({ opacity: true })
    expect(stored({ "opacity.0": true }).tab()).toBeUndefined()
  })

  it("refuses an empty map, a list, and more than 64 marks", () => {
    expect(stored({}).tab()).toBeUndefined()
    expect(stored(["fills"]).tab()).toBeUndefined()
    const many = Object.fromEntries(Array.from({ length: 65 }, (_, at) => [`field${at}`, true]))
    expect(stored(many).entry()).toMatchObject({ refused: "limit", field: "field64" })
    expect(stored(many).tab()).toBeUndefined()
    expect(stored(many).server()).toBeUndefined()
  })

  it.each([
    ["text", "fills"],
    ["a number", 5],
    ["null", null],
    ["true", true],
  ])("refuses a stored hand that is %s rather than a map", (_, hand) => {
    expect(stored(hand).entry()).toMatchObject({ refused: "shape" })
    expect(stored(hand).tab()).toBeUndefined()
    expect(stored(hand).server()).toBeUndefined()
  })

  it("refuses a write key that only looks like a mark, such as one with an underscore for the dot", () => {
    const doom = sampleDeck()
    const edit = readEdit(
      wire({ once: "x", author: person, writes: [{ node: ids.title, prop: "hand_fills", value: true }] }),
      doom,
    )
    expect(edit).toMatchObject({ refused: expect.anything() })
  })

  it("describes what a stored hand may hold, in order, so a change to the fields a hand edit keeps moves the deck format", () => {
    const described = (storedShape() as { readonly props: Record<string, unknown> }).props.hand as {
      readonly hand: { readonly fields: readonly string[]; readonly count: number; readonly mark: boolean }
    }
    const { fields, count, mark } = described.hand
    expect(fields.length).toBeGreaterThan(20)
    expect(fields).toEqual([...fields].sort())
    for (const field of fields) expect(stored({ [field]: true }).tab(), field).toBeDefined()
    expect(stored({ "box.z": true, [fields[0]!]: true }).tab()).toBeUndefined()
    expect({ count, mark }).toEqual({ count: 64, mark: true })
  })

  it("refuses marks on a layer kind that cannot hold them", () => {
    for (const node of [ids.deck, ids.row, ids.slide]) {
      expect(stored({ fills: true }, node).tab()).toBeUndefined()
      expect(stored({ fills: true }, node).server()).toBeUndefined()
    }
  })

  it("lands a mark write from any edit, and refuses a whole map, a field no hand edit keeps, false and a slide's mark", () => {
    const doom = sampleDeck()
    expect(handOf(marked(doom, [mark(ids.title, "fills")]), ids.title)).toEqual({ fills: true })
    expect(marking(doom, [{ node: ids.title, prop: "hand", value: { fills: true } }])).toMatchObject({
      refused: "shape",
    })
    expect(marking(doom, [mark(ids.slide, "fills")])).toMatchObject({ refused: "shape" })
    expect(marking(doom, [mark(ids.title, "radius")])).toMatchObject({ refused: "shape" })
    expect(marking(doom, [mark(ids.title, "fills", false)])).toMatchObject({ refused: "shape" })
    const edit = (writes: readonly unknown[]) => readEdit(wire({ once: "x", author: person, writes }), doom)
    expect(edit([mark(ids.title, "fills")])).not.toMatchObject({ refused: expect.anything() })
    expect(edit([{ node: ids.title, prop: "hand", value: { fills: true } }])).toMatchObject({ refused: "shape" })
    expect(edit([mark(ids.title, "radius")])).toMatchObject({ refused: "shape" })
    expect(edit([mark(ids.title, "fills", false)])).toMatchObject({ refused: "shape" })
    expect(edit([mark(ids.slide, "fills")])).toMatchObject({ refused: "shape" })
  })

  it("keeps one revision per mark, takes null as clearing one, and drops the map when empty", () => {
    const doom = marked(sampleDeck(), [mark(ids.title, "fills"), mark(ids.title, "box.x")])
    const later = marked(doom, [mark(ids.title, "text.chars")])
    expect(later.revs.get(ids.title)?.get("hand.fills" as never)).toBe(doom.rev)
    expect(later.revs.get(ids.title)?.get("hand.text.chars" as never)).toBe(later.rev)
    const none = marked(later, [mark(ids.title, "fills", null), mark(ids.title, "box.x", null)])
    expect(handOf(none, ids.title)).toEqual({ "text.chars": true })
    expect(handOf(marked(none, [mark(ids.title, "text.chars", null)]), ids.title)).toBeUndefined()
  })

  it("keeps marks through an unrelated edit, its undo and its redo, and undoes a mark itself", () => {
    const doom = marked(sampleDeck(), [mark(ids.title, "fills")])
    const writes: readonly Write[] = [{ node: ids.title, prop: "box", value: box(40) }]
    const after = land(doom, writes)
    const back = invert(doom, after, { once: "step", author: person, writes, rev: after.rev })
    const undone = land(after, back)
    expect(handOf(undone, ids.title)).toEqual({ fills: true })
    expect(handOf(land(undone, writes), ids.title)).toEqual({ fills: true })
    expect(changingWrites(doom, [mark(ids.title, "fills")])).toEqual([])
    const more = [mark(ids.title, "strokes")]
    const both = marked(doom, more)
    const unmarked = invert(doom, both, { once: "mark", author: person, writes: more, rev: both.rev })
    expect(unmarked.map(({ node, prop, value }) => ({ node, prop, value }))).toEqual([mark(ids.title, "strokes", null)])
    expect(handOf(marked(both, unmarked), ids.title)).toEqual({ fills: true })
  })

  it("never paints a mark: a slide reads the same with and without them", () => {
    const doom = sampleDeck()
    const withMarks = marked(doom, [mark(ids.card, "block"), mark(ids.title, "fills"), mark(ids.caption, "box.y")])
    expect(slideKeyText(withMarks, ids.slide)).toBe(slideKeyText(doom, ids.slide))
    const resolved = (view: Doom) => JSON.stringify(resolveSlide(view, ids.slide, measureWith({})))
    expect(resolved(withMarks)).toBe(resolved(doom))
    expect(resolved(withMarks)).not.toContain("hand")
  })

  it("carries marks to a duplicate, a paste, a slide and a whole deck, and keeps the source's", () => {
    const doom = marked(sampleDeck(), [mark(ids.card, "block"), mark(ids.title, "fills")])
    let minted = 0
    const mint = () => `c:${(minted += 1)}` as NodeId
    const duplicate = duplicateWrites(doom, [ids.card], mint)
    const duplicated = land(doom, duplicate.writes)
    expect(handOf(duplicated, ids.card)).toEqual({ block: true })
    expect(handOf(duplicated, duplicate.made.get(ids.card)!)).toEqual({ block: true })
    expect(handOf(duplicated, duplicate.made.get(ids.title)!)).toEqual({ fills: true })
    const pasted = land(doom, pasteWrites({ view: doom, roots: [ids.card] }, doom, ids.slide, mint).writes)
    expect([...pasted.nodes.values()].filter((node) => propOf(node, "hand") !== undefined)).toHaveLength(4)
    const read = readEdit(wire(liveClone(doom)), emptyDoom)
    expect(read).not.toMatchObject({ refused: expect.anything() })
    const clone = applyEdit(emptyDoom, { ...(read as Exclude<typeof read, { refused: unknown }>), rev: rev(1) })
    expect(isRefusal(clone) ? undefined : handOf(clone, ids.title)).toEqual({ fills: true })
    const slide = applyEdit(emptyDoom, { ...slideClone(doom, ids.slide), rev: rev(1) })
    expect(isRefusal(slide) ? undefined : handOf(slide, ids.card)).toEqual({ block: true })
  })

  it("leaves a template made from a deck without its marks", () => {
    const doom = marked(sampleDeck(), [mark(ids.card, "block"), mark(ids.title, "fills")])
    expect(markWrites(doom)).toHaveLength(2)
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
    expect(anyMarks(redacted)).toBe(false)
  })
})
