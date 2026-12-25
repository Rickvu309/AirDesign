import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { createDoomDeck, openDoomDeck } from "./doom-deck-open.js"
import { memoryDoomRemote, type DoomRemote } from "./doom-remote.js"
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

function heard() {
  const memory = memoryDoomRemote(({ product }) => (product === "page" ? page : start))
  const bodies: unknown[] = []
  const remote: DoomRemote = {
    ...memory,
    create: (body) => {
      bodies.push(body)
      return memory.create(body)
    },
    open: (body) => {
      bodies.push(body)
      return memory.open(body)
    },
  }
  return { remote, bodies }
}

it("asks for a page in the size a person chose, and never again when it opens", async () => {
  const { remote, bodies } = heard()
  const options = { start: { product: "page", format: "portrait" } } as const
  const made = await createDoomDeck(remote, "flyer", { ...options, storage: memoryStorage() })
  if (!made.ok) throw new Error(made.refusal)
  expect(doom.deckProduct(made.deck.view())).toBe("page")
  const opened = await openDoomDeck(remote, "flyer", { ...options, storage: memoryStorage() })
  if (!opened.ok) throw new Error(opened.refusal)
  expect(doom.deckProduct(opened.deck.view())).toBe("page")
  expect(bodies).toEqual([
    { deck: "flyer", product: "page", format: "portrait" },
    { deck: "flyer", onces: [], held: [] },
  ])
})

it("makes a deck with the deck's id alone", async () => {
  const { remote, bodies } = heard()
  const made = await createDoomDeck(remote, "board", { storage: memoryStorage() })
  if (!made.ok) throw new Error(made.refusal)
  expect(doom.deckProduct(made.deck.view())).toBe("deck")
  expect(bodies).toEqual([{ deck: "board" }])
})
