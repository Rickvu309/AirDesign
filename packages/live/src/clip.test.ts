import * as doom from "@airdesign/doom"
import { notesText, testTheme } from "@airdesign/doom/testing"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { firstAccount, installIndexedDb, signInAs } from "./browser-fixtures.js"
import { deleteDatabase, dropAccount, dropDeck, shelveClip, shelvedClip } from "./index.js"
import { changeSlot } from "./store.js"

const box = { x: 0, y: 0, w: 100, h: 100, rotation: 0, flipH: false, flipV: false }
const { doom: view } = doom.doomFromTree({
  theme: testTheme,
  slides: [
    {
      props: { notes: notesText("Say this first") },
      children: ["Card", "Beside"].map((name) => ({ type: "shape" as const, name, props: { box } })),
    },
    { children: [{ type: "shape", name: "Elsewhere", props: { box } }] },
  ],
})
const [slide] = doom.slidesOf(view)
const roots = doom.childrenOf(view, slide!.id).flatMap(({ id }, at) => (at === 0 ? id : []))
const clip = { view, roots, deck: "deck-one" }

beforeEach(() => installIndexedDb())
afterEach(async () => {
  vi.unstubAllGlobals()
  await deleteDatabase()
})

it("holds the last copy for another page or tab, and only for the copy the clipboard names", async () => {
  expect(await shelvedClip("first")).toBeUndefined()
  await shelveClip("first", clip)
  signInAs(firstAccount)
  const held = await shelvedClip("first")
  expect(held).toMatchObject({ deck: "deck-one", roots })
  expect(held!.view.nodes.get(roots[0]!)).toEqual(view.nodes.get(roots[0]!))
  await shelveClip("second", clip)
  expect(await shelvedClip("first")).toBeUndefined()
})

it("holds the copied layers and nothing beside them", async () => {
  await shelveClip("mine", clip)
  const { view: kept } = (await shelvedClip("mine"))!
  expect(doom.slidesOf(kept).map(({ id }) => id)).toEqual([slide!.id])
  expect(doom.childrenOf(kept, slide!.id).map(({ id }) => id)).toEqual(roots)
  expect(slide).toHaveProperty("notes")
  expect(kept.nodes.get(slide!.id)).not.toHaveProperty("notes")
})

it("goes with its deck when that leaves the computer, and stays when another does", async () => {
  await shelveClip("mine", clip)
  await dropDeck("deck-two")
  expect(await shelvedClip("mine")).toBeDefined()
  await dropDeck("deck-one")
  expect(await shelvedClip("mine")).toBeUndefined()
})

it("keeps a copy from the next person on the same computer, and drops it with the account's other files", async () => {
  await shelveClip("mine", clip)
  signInAs("b".repeat(32))
  expect(await shelvedClip("mine")).toBeUndefined()
  signInAs(firstAccount)
  await dropAccount(firstAccount)
  expect(await shelvedClip("mine")).toBeUndefined()
})

it.each([
  ["a deck it cannot read", { fold: { rev: "one" } }],
  ["layers that are not in it", { roots: ["x:1", 7] }],
  ["no deck", { deck: 7 }],
])("pastes nothing from a copy with %s", async (_, change) => {
  await shelveClip("damaged", clip)
  await changeSlot("\u0003clipboard", (held) => ({ ...(held as object), ...change }))
  expect(await shelvedClip("damaged")).toBeUndefined()
})
