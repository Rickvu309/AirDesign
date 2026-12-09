import * as doom from "@airdesign/doom"
import { foldToJson, placement, sharedFoldJson, starts, testTheme } from "@airdesign/doom/testing"
import { afterEach, beforeEach, expect, it } from "vitest"
import { installIndexedDb } from "./browser-fixtures.js"
import { deleteDatabase } from "./device.js"
import { deviceStorage } from "./doom-storage.js"
import { deckNode, nudge, placed, slide, start, tabs, words } from "./testing/offline-tabs.js"

const card = {
  definition: "deck/card",
  kind: "block",
  v: 1,
  props: { title: { type: "text", default: "Title" } },
  root: { type: "frame", name: "Card", children: [{ type: "shape", name: "Title" }] },
}

const define = (value: unknown): doom.Write => ({ node: deckNode, prop: "definitions.deck/card@1" as never, value })

const carrying: doom.Edit = {
  ...start,
  writes: [
    ...start.writes,
    { node: deckNode, prop: "theme", value: testTheme },
    { node: deckNode, prop: "size", value: { w: 1920, h: 1080 } },
    define(card),
  ],
}

const block = (title: string): doom.TreeNode => ({
  type: "frame",
  name: "Card",
  props: { box: placed(0), origin: { block: "deck/card", v: 1, props: { title } } },
  children: [{ type: "shape", name: "Title", props: { box: placed(0), text: words(title) } }],
})

function written(view: doom.Doom, intent: doom.Intent, mint: () => doom.NodeId): readonly doom.Write[] {
  const made = doom.intentWrites(view, [intent], { mint, placement, starts })
  if ("refused" in made) throw new Error(JSON.stringify(made))
  return made.writes
}

const titleOf = (view: doom.Doom, root: doom.NodeId) =>
  doom.propOf(
    doom.childrenOf(view, root).find((child) => doom.propOf(child, "name") === "Title"),
    "text",
  )?.chars

beforeEach(installIndexedDb)
afterEach(deleteDatabase)

it("opens a deck that carries a definition in two tabs, and a block drawn from it redraws offline and converges", async () => {
  const { cut, mine, theirs } = await tabs(carrying, doom.applyEdit)
  expect(doom.propOf(doom.deckNode(theirs.view()), "definitions")).toEqual({ "deck/card@1": card })
  expect(mine.push(written(mine.view(), { op: "paste", piece: block("Q3"), parent: slide }, mine.mint)).ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  const root = doom.childrenOf(mine.view(), slide).at(-1)!.id
  await theirs.catchUp()
  expect(doom.propOf(theirs.view().nodes.get(root), "origin")).toMatchObject({ block: "deck/card", v: 1 })
  cut.off = true
  const rebuild: doom.Intent = { op: "rebuild", target: root, base: block("Q3"), next: block("Q4") }
  expect(mine.push(written(mine.view(), rebuild, mine.mint)).ok).toBe(true)
  expect(theirs.push(nudge(40)).ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  cut.off = false
  expect(await mine.sync()).toEqual({ ok: true })
  await theirs.catchUp()
  expect(mine.notices()).toEqual([])
  expect(titleOf(theirs.view(), root)).toBe("Q4")
  expect(doom.propOf(theirs.view().nodes.get(root), "origin")).toMatchObject({ v: 1, props: { title: "Q4" } })
  expect(sharedFoldJson(theirs.view())).toEqual(sharedFoldJson(mine.view()))
})

it("lands a definition one tab saves, and the other tab follows it", async () => {
  const { mine, theirs } = await tabs(carrying, doom.applyEdit)
  const other = { ...card, v: 2 }
  const write = { node: deckNode, prop: "definitions.deck/card@2" as never, value: other }
  expect(mine.push([write]).ok).toBe(true)
  expect(await mine.sync()).toEqual({ ok: true })
  await theirs.catchUp()
  expect(doom.propOf(doom.deckNode(theirs.view()), "definitions")).toEqual({
    "deck/card@1": card,
    "deck/card@2": other,
  })
  expect(sharedFoldJson(theirs.view())).toEqual(sharedFoldJson(mine.view()))
})

it("keeps a deck's definitions on the device and reopens them exactly", async () => {
  const { mine } = await tabs(carrying, doom.applyEdit)
  const storage = deviceStorage("definitions")
  await storage.write({ fold: mine.view(), queue: [] })
  const read = await deviceStorage("definitions").read()
  expect(JSON.stringify(foldToJson(read!.fold!))).toBe(JSON.stringify(foldToJson(mine.view())))
})
