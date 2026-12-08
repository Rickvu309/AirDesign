import * as doom from "@airdesign/doom"
import { orderKeyBetween } from "@airdesign/doom"
import { expect, it } from "vitest"
import { createDoomDeck, openDoomDeck } from "./doom-deck-open.js"
import { memoryDoomRemote, type DoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"

const id = doom.nodeId
const deckNode = id("s:1")
const row = id("s:2")
const slide = id("s:3")
const at = (parent: doom.NodeId) => ({ id: parent, at: orderKeyBetween(null, null) })
const person = { kind: "person", id: "tab" } as const

const start: doom.Edit = {
  once: "start",
  author: person,
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
  ],
}

const named = (name: string): doom.Write => ({ node: deckNode, prop: "name", value: name })

async function deckWithHistory(remote: DoomRemote, deck: string, edits: number) {
  const made = await createDoomDeck(remote, deck, { client: "old", storage: memoryStorage() })
  if (!made.ok) throw new Error(JSON.stringify(made))
  for (let at = 1; at <= edits; at += 1) expect(made.deck.push([named(`Deck ${String(at)}`)]).ok).toBe(true)
  expect(await made.deck.sync()).toEqual({ ok: true })
}

function counted(remote: DoomRemote) {
  const sent: string[] = []
  const door: DoomRemote = {
    ...remote,
    edit: (body) => {
      sent.push(body.edit.once)
      return remote.edit(body)
    },
  }
  return { door, sent }
}

it("opens a deck with many past edits without their onces, and a reopen drops the queued edits that landed", async () => {
  const remote = memoryDoomRemote(start)
  await deckWithHistory(remote, "history", 30)

  const fresh = await openDoomDeck(remote, "history", { client: "fresh", storage: memoryStorage() })
  if (!fresh.ok) throw new Error(JSON.stringify(fresh))
  expect(fresh.deck.server().rev).toBe(31)
  expect([...fresh.deck.server().onces.keys()]).toEqual([])

  const landed: doom.Edit = { once: "landed-before", author: person, writes: [named("Landed")] }
  const waiting: doom.Edit = { once: "still-queued", author: person, writes: [named("Queued")] }
  expect(await remote.edit({ deck: "history", edit: landed })).toMatchObject({ ok: true, rev: 32 })
  const storage = memoryStorage()
  await storage.write({ queue: [landed, waiting].map((edit) => ({ edit, after: edit.writes.map(() => null) })) })
  const { door, sent } = counted(remote)

  const reopened = await openDoomDeck(door, "history", { client: "back", storage })
  if (!reopened.ok) throw new Error(JSON.stringify(reopened))
  expect(reopened.deck.server().onces).toEqual(new Map([["landed-before", 32]]))
  expect(reopened.deck.pending().map((edit) => edit.once)).toEqual(["still-queued"])
  expect(await reopened.deck.sync()).toEqual({ ok: true })
  expect(sent).toEqual(["still-queued"])
  expect(reopened.deck.server().rev).toBe(33)
  expect(storage.saved()?.queue).toEqual([])
})

it("keeps a queued edit whose answer was lost, and the session's undo, across a resync", async () => {
  const remote = memoryDoomRemote(start)
  await deckWithHistory(remote, "resync", 30)
  const trip = { lose: false, cursor: false }
  const door: DoomRemote = {
    ...remote,
    async edit(body) {
      const answer = await remote.edit(body)
      if (trip.lose) throw new TypeError("answer lost")
      return answer
    },
    async since(body, signal) {
      if (!trip.cursor) return remote.since(body, signal)
      trip.cursor = false
      return { ok: false, refusal: "cursor" }
    },
  }
  const opened = await openDoomDeck(door, "resync", { client: "tab", storage: memoryStorage() })
  if (!opened.ok) throw new Error(JSON.stringify(opened))
  const { deck } = opened

  expect(deck.push([named("Saved")]).ok).toBe(true)
  expect(await deck.sync()).toEqual({ ok: true })
  trip.lose = true
  expect(deck.push([named("Answer lost")]).ok).toBe(true)
  expect(await deck.sync()).toMatchObject({ ok: false, reason: "offline" })
  expect(deck.pending()).toHaveLength(1)
  trip.lose = false

  trip.cursor = true
  expect(await deck.catchUp()).toEqual({ ok: true })
  expect(deck.pending()).toEqual([])
  expect(deck.server().rev).toBe(33)
  expect([...deck.server().onces.values()].sort()).toEqual([32, 33])

  expect(deck.undo()).toMatchObject({ ok: true })
  expect(deck.undo()).toMatchObject({ ok: true })
  expect(await deck.sync()).toEqual({ ok: true })
  expect(doom.deckName(deck.server())).toBe("Deck 30")
})
