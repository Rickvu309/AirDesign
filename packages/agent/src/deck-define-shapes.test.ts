import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { agent } from "./testing/block-size.js"

const size = { w: 1920, h: 1080 }

const named = (fold: doom.Doom, root: doom.NodeId, name: string) =>
  doom.descendantsOf(fold, root).filter((node) => doom.propOf(node, "name") === name)

const words = (fold: doom.Doom, root: doom.NodeId, name: string) =>
  named(fold, root, name).map((node) => doom.propOf(node, "text")?.chars)

async function saved(script: string) {
  const by = agent(size)
  const deck = (await by.made()).deck as DeckId
  const answer = await by.execute(`const slide = get().slides[0]\n${script}`, deck)
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  return { fold: by.decks.get(deck)!, result: answer.fields.result as Record<string, any> }
}

it("saves a feature card with a title, a body and an icon, and places it with other words and another icon", async () => {
  const { fold, result } =
    await saved(`const card = insert({ parent: slide, kind: "frame", name: "Card", box: { x: 80, y: 200, w: 480, h: 260 }, layout: "column", gap: 16, padding: 32, fill: "background" })
const icon = insert({ parent: card, kind: "icon", name: "Icon", icon: "zap", box: { x: 0, y: 0, w: 48, h: 48 } })
const title = insert({ parent: card, kind: "text", name: "Title", text: "Fast", textStyle: "heading" })
const body = insert({ parent: card, kind: "text", name: "Body", text: "Ships in a day" })
const saved = define({ name: "feature-card", target: card, slots: { title, body, icon } })
const placed = insert({ kind: "block", block: "deck/feature-card", parent: slide, box: { x: 640, y: 200 }, title: "Secure", body: "Keys never leave the device", icon: "shield" })
;({ saved, placed })`)
  expect(result.saved).toEqual({
    block: "deck/feature-card",
    v: 1,
    props: { title: "text", body: "text", icon: "icon" },
    followed: 0,
  })
  expect(words(fold, result.placed, "Title")).toEqual(["Secure"])
  expect(words(fold, result.placed, "Body")).toEqual(["Keys never leave the device"])
  expect(doom.propOf(named(fold, result.placed, "Icon")[0], "geometry")).toEqual({
    kind: "icon",
    name: "lucide/shield",
  })
  expect(doom.propOf(fold.nodes.get(result.placed), "box")).toMatchObject({ x: 640, y: 200, w: 480 })
})

it("saves a metric tile with a number, a label and a colour, and places it in another tone", async () => {
  const { fold, result } =
    await saved(`const tile = insert({ parent: slide, kind: "frame", name: "Tile", box: { x: 80, y: 200, w: 360, h: 220 }, layout: "column", gap: 8, padding: 24, fill: "accent1" })
const number = insert({ parent: tile, kind: "text", name: "Number", text: "42%", textStyle: "title" })
const label = insert({ parent: tile, kind: "text", name: "Label", text: "Gross margin" })
const saved = define({ name: "metric-tile", target: tile, slots: { number, label, tone: { color: tile } } })
const placed = insert({ kind: "block", block: "deck/metric-tile", parent: slide, number: "$1.2M", label: "Revenue", tone: "accent2" })
;({ saved, placed })`)
  expect(result.saved.props).toMatchObject({ number: "text", label: "text" })
  expect(result.saved.props.tone).toContain("accent2")
  expect(words(fold, result.placed, "Number")).toEqual(["$1.2M"])
  expect(doom.propOf(fold.nodes.get(result.placed), "fills")).toEqual([{ kind: "solid", color: { var: "accent2" } }])
})

it("saves a row of cards as a list of records keyed by title, and places it with four cards", async () => {
  const { fold, result } =
    await saved(`const row = insert({ parent: slide, kind: "frame", name: "Row", box: { x: 80, y: 200, w: 1600, h: 300 }, layout: "row", gap: 24 })
const cards = ["Fast", "Secure", "Simple"].map((word, at) => {
  const card = insert({ parent: row, kind: "frame", name: "Card " + (at + 1), layout: "column", gap: 12, padding: 24, fill: "background", box: { x: 0, y: 0, w: 500, h: 300 } })
  insert({ parent: card, kind: "text", name: "Title", text: word })
  insert({ parent: card, kind: "text", name: "Body", text: word + " by default" })
  return card
})
const first = get({ target: cards[0] }).nodes
const saved = define({ name: "card-row", target: row, slots: { cards: { rows: cards, key: "title" }, title: first.find((n) => n.text === "Fast").id, body: first.find((n) => n.text === "Fast by default").id } })
const placed = insert({ kind: "block", block: "deck/card-row", parent: slide, box: { x: 80, y: 600 }, cards: [{ title: "One", body: "First" }, { title: "Two", body: "Second" }, { title: "Three", body: "Third" }, { title: "Four", body: "Fourth" }] })
;({ saved, placed })`)
  expect(result.saved.props).toEqual({ cards: "list of { title, body }, each with its own title" })
  const children = doom.childrenOf(fold, result.placed)
  expect(children.map((node) => doom.propOf(node, "name"))).toEqual(["Card 1", "Card 2", "Card 3", "Card 4"])
  expect(words(fold, result.placed, "Title")).toEqual(["One", "Two", "Three", "Four"])
  expect(doom.propOf(fold.nodes.get(result.placed), "origin")?.props.cards).toHaveLength(4)
})

it("keeps a block a person is editing on its version when the agent saves again in the same run, and says so", async () => {
  const by = agent(size)
  const deck = (await by.made()).deck as DeckId
  const first = await by.execute(
    `const card = insert({ parent: get().slides[0], kind: "frame", name: "Card", box: { x: 80, y: 200, w: 480, h: 200 }, layout: "column", padding: 24, fill: "background" })
const title = insert({ parent: card, kind: "text", name: "Title", text: "Fast" })
define({ name: "card", target: card, slots: { title } })
const placed = insert({ kind: "block", block: "deck/card", parent: insert({ kind: "slide" }), title: "Mine" })
;({ card, title, placed })`,
    deck,
  )
  expect(first.ok, JSON.stringify(first.fields)).toBe(true)
  const { card, title, placed } = first.fields.result as Record<string, doom.NodeId>
  const fold = by.decks.get(deck)!
  const person = doom.applyEdit(fold, {
    once: "person",
    author: { kind: "person", id: "tab" },
    writes: [
      {
        node: placed!,
        prop: "fills",
        value: [{ kind: "solid", color: { var: "accent3" } }],
        base: fold.revs.get(placed!)!.get("fills")!,
      },
    ],
    rev: doom.rev(fold.rev + 1),
  })
  if (doom.isRefusal(person)) throw new Error(JSON.stringify(person))
  by.decks.set(deck, person)
  const again = await by.execute(
    `update({ target: "${card!}", padding: 40 })
define({ name: "card", target: "${card!}", slots: { title: "${title!}" } })`,
    deck,
    String(first.fields.runId),
  )
  expect(again.ok, JSON.stringify(again.fields)).toBe(true)
  expect(again.fields.result).toMatchObject({
    v: 2,
    followed: 0,
    kept: [{ target: placed, why: expect.stringContaining("A person is changing it") }],
  })
  expect(doom.propOf(by.decks.get(deck)!.nodes.get(placed!), "origin")?.v).toBe(1)
})

it("names layers a person or agent left unnamed by their kind, and names both layers when two share a name", async () => {
  const { fold, result } =
    await saved(`const card = insert({ parent: slide, kind: "frame", box: { x: 80, y: 200, w: 480, h: 260 }, layout: "column", gap: 16, padding: 32, fill: "background" })
const title = insert({ parent: card, kind: "text", text: "Fast" })
const body = insert({ parent: card, kind: "text", text: "Ships in a day" })
const saved = define({ name: "plain-card", target: card, slots: { title, body } })
const placed = insert({ kind: "block", block: "deck/plain-card", parent: slide, box: { x: 640, y: 200 }, title: "Secure", body: "Keys stay" })
;({ saved, placed })`)
  expect(result.saved).toMatchObject({ block: "deck/plain-card", v: 1, props: { title: "text", body: "text" } })
  expect(doom.childrenOf(fold, result.placed).map((node) => doom.propOf(node, "name"))).toEqual(["Text", "Text 2"])
  expect(words(fold, result.placed, "Text 2")).toEqual(["Keys stay"])
  const by = agent(size)
  const deck = (await by.made()).deck as DeckId
  const twins = await by.execute(
    `const card = insert({ parent: get().slides[0], kind: "frame", name: "Card", box: { x: 80, y: 200, w: 480, h: 260 }, layout: "column" })
const a = insert({ parent: card, kind: "text", name: "Text", text: "Fast" })
const b = insert({ parent: card, kind: "text", name: "Text", text: "Ships" })
define({ name: "twin-card", target: card, slots: { a, b } })`,
    deck,
  )
  expect(twins.ok).toBe(false)
  expect(twins.fields.note).toMatch(
    /"Card" holds two layers named "Text", \S+ and \S+\. Rename one with update\(\{ target: "\S+", name \}\), or mark them as rows\./,
  )
})

it("refuses to save a text layer as a block, and says to put it in a frame", async () => {
  const by = agent(size)
  const deck = (await by.made()).deck as DeckId
  const answer = await by.execute(
    `define({ name: "lone", target: insert({ parent: get().slides[0], kind: "text", name: "Words", text: "Hi" }), slots: {} })`,
    deck,
  )
  expect(answer.ok).toBe(false)
  expect(answer.fields.note).toContain(
    'A saved block\'s root is a frame, and "Words" is not. Put it in a frame and save the frame.',
  )
  expect(doom.propOf(doom.deckNode(by.decks.get(deck)!), "definitions")).toBeUndefined()
})
