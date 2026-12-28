import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { guide } from "@airdesign/taste"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

import type { DeckHost } from "./deck-host.js"
import { bundledGuides, carriedGuides } from "./instructions.js"
import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const square = { w: 1080, h: 1080, product: "page" } as const
const start = () => doom.doomFromTree({ theme: testTheme, size: square, slides: [{ name: "Ad", children: [] }] }).doom

async function withMaster(more: Partial<DeckHost> = {}) {
  const decks = memoryDecks(start)
  const host: DeckHost = {
    ...decks,
    measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }),
    ...more,
  }
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String(calls)}` }
  const call = async (name: string, args: unknown) => {
    session.once = `call${String((calls += 1))}`
    const { ok, fields } = await callTool(`airdesign_${name}`, args, session, host)
    return { ok, fields: fields as Record<string, any> }
  }
  const { deck } = (await call("execute", { script: "createDeck()" })).fields
  await call("execute", {
    deck,
    script: `insert({ parent: get().slides[0], kind: "text", name: "Headline", text: "Quiet from Friday to Monday" })`,
  })
  return { call, decks, deck: deck as DeckId, count: () => decks.decks.size }
}

it("copies a page, sets its size and edits it in one script, and leaves the original as it was", async () => {
  const { call, deck, decks } = await withMaster()
  const before = decks.decks.get(deck)!
  const made = await call("execute", {
    script: `createDeck({ from: "${deck}", name: "Hush One, LinkedIn 1200x628" })
      variables({ size: { w: 1200, h: 628 } })
      update({ target: get({ target: get().slides[0] }).nodes.find((node) => node.text === "Quiet from Friday to Monday").id, text: "Quiet weekend" })
      get().size`,
  })
  expect(made.fields).toMatchObject({ ok: true, result: { w: 1200, h: 628 } })
  expect(made.fields.layers).toContain("Quiet weekend")
  expect(made.fields.size).toEqual({ w: 1200, h: 628 })
  const copy = made.fields.deck as DeckId
  expect(copy).not.toBe(deck)
  expect(decks.decks.get(deck)).toBe(before)
  const fold = decks.decks.get(copy)!
  expect(doom.deckName(fold)).toBe("Hush One, LinkedIn 1200x628")
  expect(doom.deckProduct(fold)).toBe("page")
  expect(JSON.stringify([...fold.nodes.values()])).toContain("Quiet weekend")
})

it("refuses a file it cannot copy in one sentence, and makes nothing", async () => {
  const { call, count } = await withMaster()
  const before = count()
  const { ok, fields } = await call("execute", { script: 'createDeck({ from: "nowhere" })' })
  expect(ok).toBe(false)
  expect(fields).toMatchObject({
    refusal: "field",
    field: "from",
    note: "field from. You can copy only a file this account owns, and this id names none.",
  })
  expect(count()).toBe(before)
})

it("counts a copy against the same limit as a new deck", async () => {
  const kinds: string[] = []
  const { call, deck, count } = await withMaster({
    admit: async (kind) => {
      kinds.push(kind)
      return kind === "deck" && kinds.filter((each) => each === "deck").length > 1
        ? { ok: false, text: "Five decks in one minute." }
        : { ok: true }
    },
  })
  const before = count()
  expect((await call("execute", { script: `createDeck({ from: "${deck}" })` })).fields).toMatchObject({
    ok: false,
    refusal: "rate",
    note: "Five decks in one minute.",
  })
  expect(count()).toBe(before)
})

it("names every-size from the ad guide on a page, and neither carries nor bundles it", () => {
  expect(guide("ad", "page")!.markdown).toContain("`every-size`")
  expect(guide("every-size", "page")!.markdown).toContain("createDeck({ from:")
  expect(guide("every-size", "deck")).toBeUndefined()
  expect([...carriedGuides.page, ...bundledGuides.page]).not.toContain("every-size")
})
