import { orderKeyBetween } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import type { DoomLanded } from "@airdesign/catalog"
import { describe, expect, it } from "vitest"
import { createDoomDeck, openDoomDeck } from "./doom-deck-open.js"
import { memoryDoomRemote, type DoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"
import { words } from "./testing/offline-tabs.js"

const id = doom.nodeId
const [deckNode, row, slide, title, card] = [id("s:1"), id("s:2"), id("s:3"), id("s:4"), id("s:5")] as const
const at = (parent: doom.NodeId) => ({ id: parent, at: orderKeyBetween(null, null) })

const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
    { node: title, prop: "type", value: "shape" },
    { node: title, prop: "parent", value: at(slide) },
    { node: title, prop: "text", value: words("one") },
    { node: card, prop: "type", value: "frame" },
    { node: card, prop: "parent", value: at(slide) },
    { node: card, prop: "name", value: "Card" },
  ],
}

type Answer = "server" | "offline" | "held" | DoomLanded

function steered(remote: DoomRemote) {
  let answer: Answer = "server"
  let release: () => void = () => undefined
  let holding = 0
  let sent = 0
  const wrapped: DoomRemote = {
    ...remote,
    since: async (body, signal) => {
      if (body.wait === true) holding += 1
      return remote.since(body, signal)
    },
    edit: async (body) => {
      sent += 1
      if (answer === "offline") throw new TypeError("offline")
      if (answer === "held") await new Promise<void>((resolve) => (release = resolve))
      return answer === "server" || answer === "held" ? remote.edit(body) : answer
    },
  }
  return {
    remote: wrapped,
    answer: (next: Answer) => {
      answer = next
    },
    release: () => release(),
    holding: () => holding,
    sent: () => sent,
  }
}

let names = 0

async function opened(remote: DoomRemote, client: string, how: "create" | "open") {
  const deck = await (how === "create" ? createDoomDeck : openDoomDeck)(remote, `status${String(names)}`, {
    client,
    once: (() => {
      let next = 0
      return () => `${client}-${String((next += 1))}`
    })(),
    storage: memoryStorage(),
    pause: () => new Promise((resolve) => setTimeout(resolve, 1)),
  })
  if (!deck.ok) throw new Error(JSON.stringify(deck))
  return deck.deck
}

async function pair() {
  names += 1
  const shared = memoryDoomRemote(start)
  const steer = steered(shared)
  const mine = await opened(steer.remote, "a", "create")
  const theirs = await opened(shared, "b", "open")
  return { steer, mine, theirs }
}

describe("a deck's status", () => {
  it("is saved with nothing to send, saving while an edit is out, and saved once it lands", async () => {
    const { steer, mine } = await pair()
    expect(mine.status()).toEqual({ kind: "saved" })
    steer.answer("held")
    mine.push([{ node: card, prop: "name", value: "Sent" }])
    expect(mine.status()).toEqual({ kind: "saving" })
    expect(mine.status()).toBe(mine.status())
    steer.answer("server")
    const synced = mine.sync()
    steer.release()
    expect(await synced).toEqual({ ok: true })
    expect(mine.status()).toEqual({ kind: "saved" })
  })

  it("is offline while edits wait for the network, and saved when they land after it comes back", async () => {
    const { steer, mine } = await pair()
    steer.answer("offline")
    let told = 0
    mine.subscribe(() => (told += 1))
    mine.push([{ node: card, prop: "name", value: "Off" }])
    expect(await mine.sync()).toEqual({ ok: false, reason: "offline" })
    expect(mine.status()).toEqual({ kind: "offline" })
    const tellsBefore = told
    expect(told).toBeGreaterThan(0)
    steer.answer("server")
    expect(await mine.sync()).toEqual({ ok: true })
    expect(mine.status()).toEqual({ kind: "saved" })
    expect(told).toBeGreaterThan(tellsBefore)
  })

  it("is blocked while the server refuses to take edits at all, and keeps them to send", async () => {
    const { steer, mine } = await pair()
    steer.answer({ ok: false, refusal: "session" })
    mine.push([{ node: card, prop: "name", value: "Kept" }])
    expect(await mine.sync()).toEqual({ ok: false, reason: "blocked", refusal: "session" })
    expect(mine.status()).toEqual({ kind: "blocked" })
    expect(mine.pending()).toHaveLength(1)
  })

  it("waits to send again when AirDesign fails to take an edit, and saves once it does", async () => {
    const { steer, mine } = await pair()
    steer.answer({ ok: false, refusal: "server" })
    mine.push([{ node: card, prop: "name", value: "Later" }])
    expect(await mine.sync()).toEqual({ ok: false, reason: "failing" })
    expect(mine.status()).toEqual({ kind: "failing" })
    expect(mine.pending()).toHaveLength(1)
    steer.answer("server")
    expect(await mine.sync()).toEqual({ ok: true })
    expect(mine.status()).toEqual({ kind: "saved" })
  })

  it("stops sending an edit the server cannot read while it keeps following the deck", async () => {
    const { steer, mine, theirs } = await pair()
    const stop = new AbortController()
    const following = mine.follow(stop.signal)
    await expect.poll(() => steer.holding()).toBe(1)
    steer.answer({ ok: false, refusal: "payload" })
    mine.push([{ node: card, prop: "name", value: "Stuck" }])
    await expect.poll(() => mine.status()).toEqual({ kind: "blocked" })
    for (const chars of ["one", "two", "three"]) {
      theirs.push([{ node: title, prop: "text", value: words(chars) }])
      expect(await theirs.sync()).toEqual({ ok: true })
    }
    await expect.poll(() => mine.server().rev).toBe(theirs.server().rev)
    expect(steer.sent()).toBe(1)
    expect(mine.pending()).toHaveLength(1)
    stop.abort()
    await following
  })

  it("sends an edit refused for a lapsed session again once following shows the session is back", async () => {
    const { steer, mine, theirs } = await pair()
    const stop = new AbortController()
    const following = mine.follow(stop.signal)
    await expect.poll(() => steer.holding()).toBe(1)
    steer.answer({ ok: false, refusal: "session" })
    mine.push([{ node: card, prop: "name", value: "Back" }])
    await expect.poll(() => mine.status()).toEqual({ kind: "blocked" })
    steer.answer("server")
    theirs.push([{ node: title, prop: "text", value: words("theirs") }])
    expect(await theirs.sync()).toEqual({ ok: true })
    await expect.poll(() => mine.status()).toEqual({ kind: "saved" })
    stop.abort()
    await following
  })

  it("says how many edits a refusal set aside, counting the edits queued behind it, until the notices are cleared", async () => {
    const { mine, theirs } = await pair()
    theirs.push([{ node: title, prop: "text", value: words("theirs") }])
    expect(await theirs.sync()).toEqual({ ok: true })
    mine.push([{ node: title, prop: "text", value: words("mine") }])
    mine.push([{ node: title, prop: "text", value: words("mine again") }])
    mine.push([{ node: card, prop: "name", value: "Unrelated" }])
    expect(await mine.sync()).toEqual({ ok: true })
    expect(mine.status()).toEqual({ kind: "set-aside", edits: 2, tooLarge: false })
    expect(mine.status()).toBe(mine.status())
    mine.clearNotices()
    expect(mine.status()).toEqual({ kind: "saved" })
  })

  it("says an edit refused for its size was set aside as too large", async () => {
    const { steer, mine } = await pair()
    steer.answer({ ok: false, refusal: "size" })
    mine.push([{ node: card, prop: "name", value: "Huge" }])
    steer.answer("server")
    await mine.sync()
    expect(mine.status()).toEqual({ kind: "set-aside", edits: 1, tooLarge: true })
  })

  it.each(["account", "deck"] as const)(
    "says an edit refused because the %s is full was set aside for that reason",
    async (field) => {
      const { steer, mine } = await pair()
      steer.answer({ ok: false, refusal: "edit", refused: "limit", field })
      mine.push([{ node: card, prop: "name", value: "Full" }])
      steer.answer("server")
      await mine.sync()
      expect(mine.status()).toEqual({ kind: "set-aside", edits: 1, tooLarge: false, full: field })
    },
  )

  it("sends an edit AirDesign could not take again while following, with no new edit to wake it", async () => {
    const { steer, mine } = await pair()
    const stop = new AbortController()
    const following = mine.follow(stop.signal)
    await expect.poll(() => steer.holding()).toBe(1)
    steer.answer("offline")
    mine.push([{ node: card, prop: "name", value: "Again" }])
    await expect.poll(() => mine.status()).toEqual({ kind: "offline" })
    steer.answer("server")
    await expect.poll(() => mine.status()).toEqual({ kind: "saved" })
    expect(mine.pending()).toEqual([])
    stop.abort()
    await following
  })
})

describe("a deck whose device storage fails", () => {
  it("says edits are at risk while they wait unsent and the device cannot keep them, and recovers on the next good write", async () => {
    names += 1
    const shared = memoryDoomRemote(start)
    const steer = steered(shared)
    const kept = memoryStorage()
    let full = false
    const failing = {
      ...kept,
      write: async (changed: Parameters<typeof kept.write>[0]) => {
        if (full) throw new DOMException("full", "QuotaExceededError")
        return kept.write(changed)
      },
    }
    const made = await createDoomDeck(steer.remote, `status${String(names)}`, { client: "a", storage: failing })
    if (!made.ok) throw new Error("create")
    const mine = made.deck
    full = true
    steer.answer("held")
    mine.push([{ node: card, prop: "name", value: "At risk" }])
    await expect.poll(() => mine.status()).toEqual({ kind: "storage-failed" })
    full = false
    steer.answer("server")
    const synced = mine.sync()
    steer.release()
    expect(await synced).toEqual({ ok: true })
    expect(mine.status()).toEqual({ kind: "saved" })
    expect(kept.saved()?.queue).toEqual([])
  })
})
