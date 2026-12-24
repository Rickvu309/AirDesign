import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { openDoomDeck } from "./doom-deck-open.js"
import { memoryStorage } from "./doom-storage.js"
import { deckNode, nudge, renamed, start, tabs, typed, xOf } from "./testing/offline-tabs.js"

const page: doom.Edit = { ...start, writes: [...start.writes, { node: deckNode, prop: "product", value: "page" }] }

it("answers page in both tabs after undo, redo, an offline replay and a reload", async () => {
  const { cut, mine, theirs, remote } = await tabs(page)
  cut.off = true
  expect(mine.push(nudge(40)).ok).toBe(true)
  expect(mine.push([renamed]).ok).toBe(true)
  for (const press of ["undo", "undo", "redo"] as const) {
    expect(mine[press]().ok).toBe(true)
    expect(doom.deckProduct(mine.view())).toBe("page")
  }
  expect(theirs.push(typed).ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  cut.off = false
  expect(await mine.sync()).toEqual({ ok: true })
  await theirs.catchUp()
  const reopened = await openDoomDeck(remote, "replay", { client: "c", storage: memoryStorage() })
  if (!reopened.ok) throw new Error(JSON.stringify(reopened))
  for (const tab of [mine, theirs, reopened.deck]) {
    expect(doom.deckProduct(tab.server())).toBe("page")
    expect(xOf(tab.server())).toBe(40)
  }
})

it("undoes back to the start of a page file and keeps its product", async () => {
  const { mine } = await tabs(page)
  expect(mine.push([renamed]).ok).toBe(true)
  while (mine.undo().ok) expect(doom.deckProduct(mine.view())).toBe("page")
  expect(doom.deckProduct(mine.view())).toBe("page")
})
