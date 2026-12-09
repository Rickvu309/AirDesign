import { describe, expect, it } from "vitest"
import {
  type Doom,
  type Write,
  applyEdit,
  deckParts,
  definitionLimits,
  duplicateWrites,
  emptyDoom,
  liveClone,
  pasteWrites,
  isRefusal,
  nodeId,
  propOf,
  measureWith,
  readFold,
  resolveSlide,
  rev,
  slidesOf,
} from "../index.js"
import { noPlaceholders, redactDeck } from "../redact/index.js"
import { seededDraw, testVocabulary } from "../testing/placeholder-vocabulary.js"
import { rules } from "../testing/problem-rules.js"
import { changingWrites, foldToJson } from "../model/index.js"
import { invert } from "../testing/index.js"
import { box, create, ids, land, once, person, sampleDeck } from "../testing/sample-deck.js"

const wire = (value: unknown): unknown => JSON.parse(JSON.stringify(value))

const card = (v = 1, title = "Title") => ({
  definition: "deck/card",
  kind: "block",
  v,
  props: { title: { type: "text", default: title } },
  root: {
    type: "frame",
    name: "Card",
    children: [{ type: "shape", name: "Title", props: { label: { $slot: "title" } } }],
  },
})

const define = (entry: string, value: unknown): Write => ({
  node: ids.deck,
  prop: `definitions.${entry}` as never,
  value,
})

const origin = (block: string, v?: number) => ({ block, ...(v === undefined ? {} : { v }), props: { title: "Q3" } })

function defining(doom: Doom, writes: readonly Write[]): Doom {
  const landed = applyEdit(doom, { once: once(), author: person, writes, rev: rev(doom.rev + 1) })
  if (isRefusal(landed)) throw new Error(`refused ${JSON.stringify(landed)}`)
  return landed
}

const tryDefining = (doom: Doom, writes: readonly Write[]) =>
  applyEdit(doom, { once: once(), author: person, writes, rev: rev(doom.rev + 1) })

const block = nodeId("t:20")
const placed = (v?: number): Write[] =>
  create(
    block,
    "frame",
    ids.slide,
    { node: block, prop: "box", value: box(10) },
    { node: block, prop: "origin", value: origin("deck/card", v) },
  )

describe("a deck that carries its own definitions", () => {
  it("takes a definition write on the deck layer, through the same edit every path lands, and refuses one on any other layer", () => {
    const doom = sampleDeck()
    const held = defining(doom, [define("deck/card@1", card())])
    expect(held.nodes.get(ids.deck)).toMatchObject({ definitions: { "deck/card@1": card() } })
    const elsewhere = applyEdit(doom, {
      once: once(),
      author: person,
      writes: [{ node: ids.slide, prop: "definitions.deck/card@1" as never, value: card() }],
      rev: rev(doom.rev + 1),
    })
    expect(elsewhere).toMatchObject({ refused: "shape", node: ids.slide, prop: "definitions.deck/card@1" })
  })

  it("reads a stored map and a block's pinned version back through JSON exactly", () => {
    const doom = land(
      defining(sampleDeck(), [define("deck/card@1", card()), define("deck/card@2", card(2))]),
      placed(2),
    )
    const read = readFold(wire(foldToJson(doom)))
    expect(read).toBeDefined()
    expect(JSON.stringify(foldToJson(read!))).toBe(JSON.stringify(foldToJson(doom)))
    expect(read!.nodes.get(block)).toMatchObject({ origin: { block: "deck/card", v: 2 } })
  })

  it("refuses a stored map whose keys, names or versions are not a pinned deck name", () => {
    const fold = wire(foldToJson(sampleDeck())) as { nodes: Record<string, Record<string, unknown>> }
    const opens = (definitions: unknown) =>
      readFold({ ...fold, nodes: { ...fold.nodes, [ids.deck]: { ...fold.nodes[ids.deck], definitions } } })
    expect(opens({ "deck/card@1": card() })).toBeDefined()
    for (const bad of [
      JSON.parse(`{"__proto__": ${JSON.stringify(card())}}`) as unknown,
      { "card@1": { ...card(), definition: "card" } },
      { "deck/card": card() },
      { "deck/card@0": card() },
      { "deck/Card@1": card() },
      { "deck/card@1": card(2) },
      { "deck/card@1": { ...card(), definition: "deck/other" } },
      { "deck/card@1": "text" },
      {},
    ])
      expect(opens(JSON.parse(JSON.stringify(bad)))).toBeUndefined()
  })

  it("opens a deck whose map holds a definition Doom's reader refuses, and names the refused entry", () => {
    const broken = { ...card(), v: 3, root: { type: "circle", name: "x" } }
    const doom = land(defining(sampleDeck(), [define("deck/card@1", card()), define("deck/card@3", broken)]), placed(1))
    const read = readFold(wire(foldToJson(doom)))
    expect(read).toBeDefined()
    const { parts, definition } = deckParts(propOf(read!.nodes.get(ids.deck), "definitions"))
    expect(definition("deck/card@3")).toMatchObject({ refused: "definition", field: "root.type" })
    expect(parts("deck/card@3")).toBeUndefined()
    expect(parts("deck/card@1")).toMatchObject({ definition: "deck/card", v: 1 })
  })

  it("keeps an entry immutable: the same value again changes nothing, another value under its key is stale", () => {
    const doom = defining(sampleDeck(), [define("deck/card@1", card())])
    expect(changingWrites(doom, [define("deck/card@1", card())])).toEqual([])
    expect(tryDefining(doom, [define("deck/card@1", card(1, "Other"))])).toMatchObject({ refused: "stale" })
  })

  it("lands a block naming a definition the deck does not hold as plain layers, new or already placed", () => {
    const doom = defining(sampleDeck(), [define("deck/card@1", card())])
    const plain = applyEdit(doom, { once: once(), author: person, writes: placed(2), rev: rev(doom.rev + 1) })
    if (isRefusal(plain)) throw new Error(JSON.stringify(plain))
    expect(plain.nodes.get(block)).not.toHaveProperty("origin")
    const linked = defining(doom, placed(1))
    const renamed = defining(linked, [{ node: block, prop: "origin", value: origin("deck/card", 2) }])
    expect(renamed.nodes.get(block)).not.toHaveProperty("origin")
  })

  it("refuses a version on any block but a deck's own, so no product write stores one, and still opens a deck holding one", () => {
    const doom = sampleDeck()
    for (const name of ["statement", "Deck/card", "deckcard"]) {
      const writes = create(
        block,
        "frame",
        ids.slide,
        { node: block, prop: "box", value: box(10) },
        { node: block, prop: "origin", value: origin(name, 2) },
      )
      expect(applyEdit(doom, { once: once(), author: person, writes, rev: rev(doom.rev + 1) })).toMatchObject({
        refused: "shape",
        node: block,
        prop: "origin",
      })
    }
    const stored = wire(foldToJson(doom)) as { nodes: Record<string, Record<string, unknown>> }
    stored.nodes[ids.slide] = { ...stored.nodes[ids.slide], origin: origin("statement", 2) }
    expect(readFold(stored)).toBeUndefined()
  })

  it("never removes a definition a block on the deck names, lets go of one only a deleted block names, and removes one nobody names", () => {
    const start = sampleDeck()
    const held = land(defining(start, [define("deck/card@1", card()), define("deck/card@2", card(2))]), placed(1))
    const kept = defining(held, [define("deck/card@1", null), define("deck/card@2", null)])
    expect(Object.keys(propOf(kept.nodes.get(ids.deck), "definitions") ?? {})).toEqual(["deck/card@1"])
    const gone = land(held, [{ node: block, prop: "parent", value: null }])
    const freed = defining(gone, [define("deck/card@1", null), define("deck/card@2", null)])
    expect(propOf(freed.nodes.get(ids.deck), "definitions")).toBeUndefined()
    const bare = defining(defining(start, [define("deck/card@2", card(2))]), [define("deck/card@2", null)])
    expect(bare.nodes.get(ids.deck)).not.toHaveProperty("definitions")
    const { rev: _was, ...before } = start.nodes.get(ids.deck)!
    const { rev: _now, ...after } = bare.nodes.get(ids.deck)!
    expect(JSON.stringify(after)).toBe(JSON.stringify(before))
  })

  it("undoes an added definition exactly, and keeps it when a block placed since names it", () => {
    const start = sampleDeck()
    const added = { once: once(), author: person, writes: [define("deck/card@1", card())], rev: rev(start.rev + 1) }
    const after = applyEdit(start, added) as Doom
    const back = defining(after, invert(start, after, added))
    const { rev: _was, ...before } = start.nodes.get(ids.deck)!
    const { rev: _now, ...restored } = back.nodes.get(ids.deck)!
    expect(JSON.stringify(restored)).toBe(JSON.stringify(before))
    const used = land(after, placed(1))
    const kept = defining(used, invert(start, after, added))
    expect(kept.nodes.get(ids.deck)).toMatchObject({ definitions: { "deck/card@1": card() } })
  })

  it("refuses a definition past the count or the bytes a deck may hold", () => {
    let doom = sampleDeck()
    const each = (at: number) => define(`deck/card@${String(at)}`, card(at))
    doom = defining(
      doom,
      Array.from({ length: definitionLimits.count }, (_, at) => each(at + 1)),
    )
    expect(tryDefining(doom, [each(definitionLimits.count + 1)])).toMatchObject({ refused: "limit" })
    const big = { ...card(1), props: { title: { type: "text", default: "x".repeat(definitionLimits.bytes) } } }
    expect(tryDefining(sampleDeck(), [define("deck/card@1", big)])).toMatchObject({ refused: "limit" })
  })
})

describe("the part lookup a deck hands the expander", () => {
  const held = (entries: Readonly<Record<string, unknown>>) => entries as never

  it("answers our parts by bare name and the deck's only by a pinned deck name, never the other way", () => {
    const ours = (name: string) => (name === "header" ? () => ({ type: "frame" as const, name }) : undefined)
    const { parts } = deckParts(held({ "deck/card@1": card() }), ours)
    expect(typeof parts("header")).toBe("function")
    expect(parts("deck/card")).toBeUndefined()
    expect(parts("deck/header@1")).toBeUndefined()
    expect(parts("deck/card@1")).toMatchObject({ v: 1 })
    expect(parts("__proto__")).toBeUndefined()
    expect(parts("deck/__proto__@1")).toBeUndefined()
  })

  it("refuses definitions that reach each other in a loop, and one whose chain is deeper than the expander allows", () => {
    const linking = (name: string, v: number, to: string) => ({
      definition: name,
      kind: "part",
      v,
      props: {},
      root: { type: "frame", name, children: [{ $part: to }] },
    })
    const loop = deckParts(
      held({
        "deck/a@1": linking("deck/a", 1, "deck/b@1"),
        "deck/b@1": linking("deck/b", 1, "deck/a@1"),
      }),
    )
    expect(loop.parts("deck/a@1")).toBeUndefined()
    expect(loop.parts("deck/b@1")).toBeUndefined()
    const chain: Record<string, unknown> = {}
    for (let at = 0; at < definitionLimits.count; at += 1)
      chain[`deck/c${String(at)}@1`] =
        at === definitionLimits.count - 1
          ? { definition: `deck/c${String(at)}`, kind: "part", v: 1, props: {}, root: { type: "frame", name: "end" } }
          : linking(`deck/c${String(at)}`, 1, `deck/c${String(at + 1)}@1`)
    const deep = deckParts(held(chain))
    expect(deep.parts("deck/c0@1")).toBeUndefined()
    expect(deep.parts(`deck/c${String(definitionLimits.count - 2)}@1`)).toBeDefined()
    const fresh = deckParts(held({ ...chain }))
    expect(fresh.parts(`deck/c${String(definitionLimits.count - 2)}@1`)).toBeDefined()
    expect(fresh.parts("deck/c0@1")).toBeUndefined()
  })
})

describe("copying a block drawn from a deck's definition", () => {
  const holding = () => land(defining(sampleDeck(), [define("deck/card@1", card())]), placed(1))
  let minted = 500
  const mint = () => nodeId(`t:${String((minted += 1))}`)

  it("keeps the link when the deck it lands in holds the same definition", () => {
    const deck = holding()
    const copies = duplicateWrites(deck, [block], mint)
    const after = land(deck, copies.writes)
    expect(propOf(after.nodes.get(copies.roots[0]!), "origin")).toMatchObject({ block: "deck/card", v: 1 })
  })

  it("pastes plain layers into a deck that lacks the definition or holds another under its name", () => {
    const from = holding()
    for (const into of [sampleDeck(), defining(sampleDeck(), [define("deck/card@1", card(1, "Other"))])]) {
      const copies = pasteWrites({ view: from, roots: [block] }, into, ids.slide, mint)
      const after = land(into, copies.writes)
      const pasted = after.nodes.get(copies.roots[0]!)
      expect(pasted).toBeDefined()
      expect(propOf(pasted, "origin")).toBeUndefined()
    }
  })
})

describe("what a deck's definitions change in its views and templates", () => {
  const holding = () =>
    land(
      defining(sampleDeck(), [
        define("deck/card@1", { ...card(), props: { title: { type: "text", default: "Acme's secret plan" } } }),
      ]),
      placed(1),
    )
  const without = (fold: Doom): Doom => {
    const deck = fold.nodes.get(ids.deck)!
    const { definitions: _held, ...rest } = deck as typeof deck & { definitions?: unknown }
    return { ...fold, nodes: new Map(fold.nodes).set(ids.deck, rest as never) }
  }

  it("duplicates a deck with its definitions and its blocks still linked to them", () => {
    const deck = defining(defining(sampleDeck(), [define("deck/card@1", card())]), placed(1))
    const copy = applyEdit(emptyDoom, { ...liveClone(deck), rev: rev(1) })
    if (isRefusal(copy)) throw new Error(JSON.stringify(copy))
    expect(propOf(copy.nodes.get(ids.deck), "definitions")).toEqual({ "deck/card@1": card() })
    expect(propOf(copy.nodes.get(block), "origin")).toEqual(origin("deck/card", 1))
  })

  it("paints every slide exactly as the same deck without them, so canvas, present, exports and the chat view agree", () => {
    const fold = holding()
    const measure = measureWith({})
    for (const slide of slidesOf(fold))
      expect(resolveSlide(fold, slide.id, measure)).toEqual(resolveSlide(without(fold), slide.id, measure))
  })

  it("leaves a template neither the definitions nor a link to them, so a definition's words never reach one", () => {
    const { doom: redacted } = redactDeck(holding(), noPlaceholders, {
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
    const stored = JSON.stringify(foldToJson(redacted))
    expect(stored).not.toContain("definitions")
    expect(stored).not.toContain("deck/card")
    expect(stored).not.toContain("secret plan")
  })
})
