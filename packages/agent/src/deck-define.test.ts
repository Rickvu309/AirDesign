import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { agent } from "./testing/block-size.js"

const size = { w: 1920, h: 1080 }

const designed = `const slide = get().slides[0]
const card = insert({ parent: slide, kind: "frame", name: "Card", box: { x: 120, y: 240, w: 520, h: 280 }, fill: "background", layout: "column", gap: 16, padding: 32 })
const icon = insert({ parent: card, kind: "icon", name: "Icon", icon: "zap", box: { x: 0, y: 0, w: 48, h: 48 } })
const title = insert({ parent: card, kind: "text", name: "Title", text: "Fast" })
const body = insert({ parent: card, kind: "text", name: "Body", text: "Ships in a day" })
const saved = define({ name: "feature-card", target: card, slots: { icon, title, body, tone: { color: card } } })
const slides = [1, 2, 3].map(() => insert({ kind: "slide" }))
const placed = slides.map((parent, at) => insert({ kind: "block", block: "deck/feature-card", parent, title: "Card " + (at + 1), body: "Body " + (at + 1), icon: "rocket" }))
;({ saved, card, slides, placed })`

const layerNamed = (fold: doom.Doom, root: doom.NodeId, name: string) =>
  doom.descendantsOf(fold, root).find((node) => doom.propOf(node, "name") === name)!

const shape = (fold: doom.Doom) =>
  [...fold.nodes.values()]
    .filter((node) => node.type === "deck" || doom.onDeck(fold.nodes, node.id))
    .map(({ rev: _rev, ...node }) => JSON.stringify(node))
    .toSorted()

const paddingOf = (fold: doom.Doom, id: doom.NodeId) => {
  const layout = doom.propOf(fold.nodes.get(id), "layout")
  return layout === undefined || layout.mode === "none" ? undefined : layout.padding
}

it("saves a designed card, places it on three slides, and a change to it reaches all three while a hand edit stays", async () => {
  const by = agent(size)
  const deck = (await by.made()).deck as DeckId
  const first = await by.execute(designed, deck)
  expect(first.ok, JSON.stringify(first.fields)).toBe(true)
  const { saved, card, placed } = first.fields.result as {
    saved: Record<string, unknown>
    card: doom.NodeId
    placed: doom.NodeId[]
  }
  expect(saved).toEqual({
    block: "deck/feature-card",
    v: 1,
    props: { icon: "icon", title: "text", body: "text", tone: expect.stringContaining("background | text") },
    followed: 0,
  })
  const before = by.decks.get(deck)!
  for (const [at, id] of placed.entries()) {
    expect(doom.propOf(before.nodes.get(id), "origin")).toMatchObject({ block: "deck/feature-card", v: 1 })
    expect(doom.propOf(layerNamed(before, id, "Title"), "text")?.chars).toBe(`Card ${String(at + 1)}`)
  }
  const typed = layerNamed(before, placed[1]!, "Body").id
  const hand = await by.execute(`update({ target: "${typed}", text: "Typed by hand" })`, deck)
  expect(hand.ok, JSON.stringify(hand.fields)).toBe(true)

  const handed = by.decks.get(deck)!
  const change = await by.execute(
    `update({ target: "${card}", padding: 48 })
define({ name: "feature-card", target: "${card}", slots: { icon: "${layerNamed(handed, card, "Icon").id}", title: "${layerNamed(handed, card, "Title").id}", body: "${layerNamed(handed, card, "Body").id}", tone: { color: "${card}" } } })`,
    deck,
  )
  expect(change.ok, JSON.stringify(change.fields)).toBe(true)
  expect(change.fields.result).toMatchObject({ block: "deck/feature-card", v: 2, followed: 3 })
  const after = by.decks.get(deck)!
  for (const [at, id] of placed.entries()) {
    expect(doom.propOf(after.nodes.get(id), "origin")).toMatchObject({ block: "deck/feature-card", v: 2 })
    expect(paddingOf(after, id)).toEqual({ t: 48, r: 48, b: 48, l: 48 })
    expect(doom.propOf(layerNamed(after, id, "Title"), "text")?.chars).toBe(`Card ${String(at + 1)}`)
  }
  expect(doom.propOf(after.nodes.get(typed), "text")?.chars).toBe("Typed by hand")
  expect(doom.propOf(layerNamed(after, placed[0]!, "Body"), "text")?.chars).toBe("Body 1")

  const undone = await by.undoRun(deck, String(change.fields.runId))
  expect(undone.ok, JSON.stringify(undone.fields)).toBe(true)
  expect(shape(by.decks.get(deck)!)).toEqual(shape(handed))
})

it("saving one card again and again keeps only the versions a block names, so the deck never fills", async () => {
  const by = agent(size)
  const deck = (await by.made()).deck as DeckId
  const first = await by.execute(designed, deck)
  expect(first.ok, JSON.stringify(first.fields)).toBe(true)
  const { card } = first.fields.result as { card: doom.NodeId }
  const held = () => Object.keys(doom.propOf(doom.deckNode(by.decks.get(deck)!), "definitions") ?? {})
  const fold = by.decks.get(deck)!
  const slots = `{ icon: "${layerNamed(fold, card, "Icon").id}", title: "${layerNamed(fold, card, "Title").id}", body: "${layerNamed(fold, card, "Body").id}" }`
  let last = first
  for (let at = 2; at <= 70; at += 1) {
    const before = by.decks.get(deck)!
    last = await by.execute(
      `update({ target: "${card}", padding: ${String(at)} })
define({ name: "feature-card", target: "${card}", slots: ${slots} })`,
      deck,
    )
    expect(last.ok, JSON.stringify(last.fields)).toBe(true)
    expect(held()).toEqual([`deck/feature-card@${String(at)}`])
    if (at === 70) {
      const undone = await by.undoRun(deck, String(last.fields.runId))
      expect(undone.ok, JSON.stringify(undone.fields)).toBe(true)
      expect(shape(by.decks.get(deck)!)).toEqual(shape(before))
    }
  }
})

it("moves a block placed 200 times on 50 slides in one save, and one undo takes the whole save back", async () => {
  const by = agent(size)
  const deck = (await by.made()).deck as DeckId
  const made = await by.execute(
    `const card = insert({ parent: get().slides[0], kind: "frame", name: "Card", box: { x: 40, y: 40, w: 400, h: 200 }, layout: "column", padding: 24, fill: "background" })
const title = insert({ parent: card, kind: "text", name: "Title", text: "Fast" })
define({ name: "card", target: card, slots: { title } })
remove({ targets: [card] })
for (let at = 1; at < 50; at += 1) insert({ kind: "slide" })
;({ card, title })`,
    deck,
  )
  expect(made.ok, JSON.stringify(made.fields)).toBe(true)
  const slides = doom.slidesOf(by.decks.get(deck)!).map(({ id }) => id)
  for (const half of [slides.slice(0, 25), slides.slice(25)]) {
    const placed = await by.execute(
      `for (const parent of ${JSON.stringify(half)}) for (let n = 0; n < 4; n += 1) insert({ kind: "block", block: "deck/card", parent, box: { x: 40 + n * 440, y: 300 }, title: "Card " + n })`,
      deck,
    )
    expect(placed.ok, JSON.stringify(placed.fields)).toBe(true)
  }
  const before = by.decks.get(deck)!
  const blocks = [...before.nodes.values()].filter((node) => doom.propOf(node, "origin")?.block === "deck/card")
  expect(blocks).toHaveLength(200)
  const started = performance.now()
  const changed = await by.execute(
    `const card = insert({ parent: get().slides[0], kind: "frame", name: "Card", box: { x: 40, y: 40, w: 400, h: 200 }, layout: "column", padding: 48, fill: "background" })
const title = insert({ parent: card, kind: "text", name: "Title", text: "Fast" })
const saved = define({ name: "card", target: card, slots: { title } })
remove({ targets: [card] })
saved`,
    deck,
  )
  const took = performance.now() - started
  expect(changed.ok, JSON.stringify(changed.fields)).toBe(true)
  expect(changed.fields.result).toMatchObject({ v: 2, followed: 200 })
  const after = by.decks.get(deck)!
  for (const { id } of blocks) {
    expect(doom.propOf(after.nodes.get(id), "origin")?.v).toBe(2)
    expect(paddingOf(after, id)).toEqual({ t: 48, r: 48, b: 48, l: 48 })
  }
  expect(Object.keys(doom.propOf(doom.deckNode(after), "definitions")!)).toEqual(["deck/card@2"])
  const bytes = Buffer.byteLength(JSON.stringify(changed.fields))
  console.log(`200 blocks on 50 slides: one save in ${String(Math.round(took))} ms, answer ${String(bytes)} B`)
  expect(bytes).toBeLessThan(24_000)
  const undone = await by.undoRun(deck, String(changed.fields.runId))
  expect(undone.ok, JSON.stringify(undone.fields)).toBe(true)
  expect(shape(by.decks.get(deck)!)).toEqual(shape(before))
}, 120_000)

it("removes a saved block no layer uses in one undo step, refuses one in use by naming where, and never reuses its versions", async () => {
  const by = agent(size)
  const deck = (await by.made()).deck as DeckId
  const first = await by.execute(designed, deck)
  expect(first.ok, JSON.stringify(first.fields)).toBe(true)
  const { card, placed } = first.fields.result as { card: doom.NodeId; placed: doom.NodeId[] }
  const inUse = await by.execute(`define({ name: "feature-card", remove: true })`, deck)
  expect(inUse.ok).toBe(false)
  expect(inUse.fields.note).toContain("deck/feature-card is used by 3 layers on slide 2, 3, 4.")
  expect((await by.execute(`remove({ targets: ${JSON.stringify(placed)} })`, deck)).ok).toBe(true)
  const deleted = await by.execute(`define({ name: "feature-card", remove: true })`, deck)
  expect(deleted.fields.result).toEqual({ removed: "deck/feature-card" })
  expect(doom.propOf(doom.deckNode(by.decks.get(deck)!), "definitions")).toBeUndefined()
  expect((await by.execute(`define({ name: "spare", target: "${card}", slots: {} })`, deck)).ok).toBe(true)
  const before = by.decks.get(deck)!
  const gone = await by.execute(`define({ name: "spare", remove: true })`, deck)
  expect(gone.fields.result).toEqual({ removed: "deck/spare" })
  expect(doom.propOf(doom.deckNode(by.decks.get(deck)!), "definitions")).toBeUndefined()
  expect((await by.undoRun(deck, String(gone.fields.runId))).ok).toBe(true)
  expect(shape(by.decks.get(deck)!)).toEqual(shape(before))
  expect((await by.execute(`define({ name: "spare", remove: true })`, deck)).ok).toBe(true)
  const again = await by.execute(`define({ name: "spare", target: "${card}", slots: {} })`, deck)
  expect(again.fields.result).toMatchObject({ block: "deck/spare", v: 2 })
  expect((await by.execute(`define({ name: "nothing", remove: true })`, deck)).fields.note).toContain(
    "deck/nothing is not saved in this deck.",
  )
})

it("tells an agent at the cap which saved blocks no layer uses", async () => {
  const by = agent(size)
  const deck = (await by.made()).deck as DeckId
  const names = Array.from({ length: 64 }, (_, at) => `b${String(at)}`)
  const made = await by.execute(
    `const card = insert({ parent: get().slides[0], kind: "frame", name: "Card", box: { x: 40, y: 40, w: 400, h: 200 } })
for (const name of ${JSON.stringify(names)}) define({ name, target: card, slots: {} })
card`,
    deck,
  )
  expect(made.ok, JSON.stringify(made.fields).slice(0, 400)).toBe(true)
  const placed = await by.execute(
    `for (const name of ${JSON.stringify(names.slice(2))}) insert({ kind: "block", block: "deck/" + name, parent: get().slides[0], box: { x: 40, y: 400 } })`,
    deck,
  )
  expect(placed.ok, JSON.stringify(placed.fields).slice(0, 400)).toBe(true)
  const full = await by.execute(
    `define({ name: "one-more", target: "${String(made.fields.result)}", slots: {} })`,
    deck,
  )
  expect(full.ok).toBe(false)
  expect(full.fields.note).toContain("Remove one no layer uses with define({ name, remove: true }): deck/b0, deck/b1.")
})

const wordy = (
  texts: number,
  chars: number,
  padding: number,
) => `const card = insert({ parent: get().slides[0], kind: "frame", name: "Card", box: { x: 40, y: 40, w: 400, h: 200 }, layout: "column", padding: ${String(padding)}, fill: "background" })
const title = insert({ parent: card, kind: "text", name: "Title", text: "T" })
for (let i = 0; i < ${String(texts)}; i += 1) insert({ parent: card, kind: "text", name: "Fixed " + i, text: ${JSON.stringify("lorem ipsum dolor sit amet ".repeat(Math.ceil(chars / 27)).slice(0, chars))} + i })
const saved = define({ name: "card", target: card, slots: { title } })
remove({ targets: [card] })
saved`

it("refuses to save a design one copy of which is over a save's budget, naming its size and the limit", async () => {
  const by = agent(size)
  const deck = (await by.made()).deck as DeckId
  const answer = await by.execute(wordy(7, 7_900, 24), deck)
  expect(answer.ok).toBe(false)
  expect(answer.fields.note).toMatch(
    /deck\/card draws 9 layers and \d{5} bytes of words per copy, more than one save can redraw \(1000 layers and 10000 bytes of words\)\. Save a smaller design\./,
  )
  expect(doom.propOf(doom.deckNode(by.decks.get(deck)!), "definitions")).toBeUndefined()
})

it("moves what one save's budget holds, names the rest, and moves the next ones on the next call, each one undo step", async () => {
  const by = agent(size)
  const deck = (await by.made()).deck as DeckId
  expect((await by.execute(wordy(2, 1_000, 24), deck)).ok).toBe(true)
  await by.execute(`for (let i = 1; i < 12; i += 1) insert({ kind: "slide" }); 0`, deck)
  const placed = await by.execute(
    `get().slides.map((parent, at) => insert({ kind: "block", block: "deck/card", parent, box: { x: 40, y: 40 }, title: "C" + at }))`,
    deck,
  )
  const ids = placed.fields.result as doom.NodeId[]
  expect(ids).toHaveLength(12)
  const before = by.decks.get(deck)!
  const started = performance.now()
  const first = await by.execute(wordy(2, 1_000, 48), deck)
  console.log(`12 copies of 2,000 bytes of words: first save ${String(Math.round(performance.now() - started))} ms`)
  expect(first.fields.result).toMatchObject({
    v: 2,
    followed: 4,
    next: 'define({ name: "card" }) moves the next ones.',
  })
  expect(first.fields.result.kept.map((each: { target: string }) => each.target)).toEqual(ids.slice(4))
  expect(first.fields.result.kept[0].why).toBe("One save moves 1000 layers and 10000 bytes of words at most.")
  const versions = (fold: doom.Doom) => ids.map((id) => doom.propOf(fold.nodes.get(id), "origin")?.v)
  expect(versions(by.decks.get(deck)!)).toEqual([2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1])
  const second = await by.execute(`define({ name: "card" })`, deck)
  expect(second.fields.result).toMatchObject({ v: 2, followed: 4 })
  const third = await by.execute(`define({ name: "card" })`, deck)
  expect(third.fields.result).toMatchObject({ v: 2, followed: 4 })
  expect(third.fields.result).not.toHaveProperty("next")
  const after = by.decks.get(deck)!
  expect(versions(after)).toEqual(Array(12).fill(2))
  expect(Object.keys(doom.propOf(doom.deckNode(after), "definitions")!)).toEqual(["deck/card@2"])
  expect((await by.execute(`define({ name: "card" })`, deck)).fields.result).toMatchObject({ followed: 0 })
  for (const run of [third, second, first]) expect((await by.undoRun(deck, String(run.fields.runId))).ok).toBe(true)
  expect(shape(by.decks.get(deck)!)).toEqual(shape(before))
})
