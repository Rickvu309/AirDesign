import * as doom from "@airdesign/doom"
import { applyDefining } from "@airdesign/doom/testing"
import { newDeckTheme } from "@airdesign/taste"
import type { DeckId } from "@airdesign/catalog"
import { expect, it } from "vitest"

import { agent } from "./testing/block-size.js"

const size = { w: 1920, h: 1080 }
const text = (chars: unknown) => ({ chars, spans: [], paras: [{}], style: "body", resize: "height", alignV: "top" })
const card = (v: number, root: unknown) => ({
  definition: "deck/card",
  kind: "block",
  v,
  props: { title: { type: "text", default: "Title", required: true }, note: { type: "text", default: "Note" } },
  root,
})
const drawn = {
  type: "frame",
  name: "Card",
  props: { box: { x: 100, y: 100, w: 600, h: 200, rotation: 0, flipH: false, flipV: false } },
  children: [
    { type: "shape", name: "Title", props: { text: text({ $slot: "title" }) } },
    { type: "shape", name: "Note", props: { text: text({ $slot: "note" }) } },
  ],
}
const broken = { ...drawn, children: [{ type: "circle", name: "Title" }] }

function deckWith(block: string, v: number) {
  const grown = doom.doomFromTree({ theme: newDeckTheme, size, slides: [{ name: "Title", children: [] }] })
  const deck = doom.deckNode(grown.doom)!.id
  const slide = grown.slides[0]!
  const held = applyDefining(grown.doom, {
    once: "define",
    author: { kind: "person", id: "test" },
    rev: doom.rev(grown.doom.rev + 1),
    writes: [
      { node: deck, prop: "definitions.deck/card@1" as never, value: card(1, drawn) },
      { node: deck, prop: "definitions.deck/card@2" as never, value: card(2, broken) },
    ],
  })
  if (doom.isRefusal(held)) throw new Error(JSON.stringify(held))
  const expanded = doom.expand(card(1, drawn) as never, { title: "Q3", note: "Margins held" })
  if (doom.isInstanceFault(expanded)) throw new Error(JSON.stringify(expanded))
  const root = doom.nodeId("t:700")
  const writes: doom.Write[] = []
  const place = (layer: doom.Layer, id: doom.NodeId, parent: doom.NodeId, at: number) => {
    writes.push(
      { node: id, prop: "type", value: layer.type },
      { node: id, prop: "parent", value: { id: parent, at: `a${String(at)}` } },
      { node: id, prop: "name", value: layer.name },
      ...Object.entries(layer.props ?? {}).map(([prop, value]) => ({ node: id, prop: prop as never, value })),
    )
    layer.children?.forEach((child, index) => place(child, doom.nodeId(`t:${String(710 + index)}`), id, index))
  }
  place(expanded.layer, root, slide, 9)
  writes.push({ node: root, prop: "origin", value: { block, v, props: expanded.props } })
  const fold = doom.applyEdit(held, {
    once: "place",
    author: { kind: "person", id: "test" },
    rev: doom.rev(held.rev + 1),
    writes,
  })
  if (doom.isRefusal(fold)) throw new Error(JSON.stringify(fold))
  return { fold, root }
}

const deckId = "0b8f7c2e-6a1d-4f5e-9c3b-2a1d0e9f8c7b" as DeckId

it("redraws a block from the deck's definition at its pinned version, keeping a hand edit", async () => {
  const { fold, root } = deckWith("deck/card", 1)
  const by = agent(size, new Map([[deckId, fold]]))
  const typed = await by.execute(`update({ target: "t:711", text: "Margins held, mostly" })`, deckId)
  expect(typed.ok, JSON.stringify(typed.fields)).toBe(true)
  const updated = await by.execute(`update({ target: "${root}", props: { title: "Q4" } })`, deckId)
  expect(updated.ok, JSON.stringify(updated.fields)).toBe(true)
  const after = by.decks.get(deckId)!
  expect(doom.propOf(after.nodes.get(root), "origin")).toEqual({
    block: "deck/card",
    v: 1,
    props: { title: "Q4", note: "Margins held" },
  })
  expect(doom.propOf(after.nodes.get(doom.nodeId("t:710")), "text")?.chars).toBe("Q4")
  expect(doom.propOf(after.nodes.get(doom.nodeId("t:711")), "text")?.chars).toBe("Margins held, mostly")
  const refused = await by.execute(`update({ target: "${root}", props: { title: "" } })`, deckId)
  expect(refused.ok).toBe(false)
  expect(JSON.stringify(refused.fields)).toContain("title")
})

it("keeps a block's layers and names why when its definition is refused or missing", async () => {
  for (const [v, says] of [
    [2, "deck/card@2 cannot redraw: root.children[0].type is refused"],
    [3, "deck/card@3 is not in this deck"],
  ] as const) {
    const { fold, root } = deckWith("deck/card", v === 3 ? 1 : v)
    const stale = v === 3 ? withOrigin(fold, root, 3) : fold
    const by = agent(size, new Map([[deckId, stale]]))
    const updated = await by.execute(`update({ target: "${root}", props: { title: "Q4" } })`, deckId)
    expect(updated.ok).toBe(false)
    expect(JSON.stringify(updated.fields)).toContain(says)
    expect(doom.foldToJson(by.decks.get(deckId)!)).toEqual(doom.foldToJson(stale))
  }
})

function withOrigin(fold: doom.Doom, root: doom.NodeId, v: number): doom.Doom {
  const node = fold.nodes.get(root)!
  const origin = doom.propOf(node, "origin")!
  const nodes = new Map(fold.nodes)
  nodes.set(root, { ...node, origin: { ...origin, v } } as doom.Node)
  return { ...fold, nodes }
}

it("lists the deck's own definitions in get, naming a refused one", async () => {
  const { fold } = deckWith("deck/card", 1)
  const by = agent(size, new Map([[deckId, fold]]))
  const read = await by.execute("get().definitions", deckId)
  expect(read.fields.result).toEqual([
    { block: "deck/card", v: 1, kind: "block", props: ["title", "note"] },
    { block: "deck/card", v: 2, refused: "root.children[0].type (one-of)" },
  ])
  const plain = agent(size)
  const made = await plain.made()
  expect((await plain.execute("get()", made.deck)).fields.result).not.toHaveProperty("definitions")
})

it("refuses props that are not an object and a slot value past its bytes, naming each, and keeps the deck", async () => {
  const { fold, root } = deckWith("deck/card", 1)
  const by = agent(size, new Map([[deckId, fold]]))
  for (const [given, field, says] of [
    [`"Q4"`, "props", "Give props as an object"],
    ["[1]", "props", "Give props as an object"],
    ["null", "props", "Give props as an object"],
    [`{ title: "x".repeat(9000) }`, "target", "title is refused (bytes)"],
  ] as const) {
    const updated = await by.execute(`update({ target: "${root}", props: ${given} })`, deckId)
    expect(updated.ok).toBe(false)
    expect(updated.fields).toMatchObject({ field })
    expect(JSON.stringify(updated.fields)).toContain(says)
    expect(doom.foldToJson(by.decks.get(deckId)!)).toEqual(doom.foldToJson(fold))
  }
})
