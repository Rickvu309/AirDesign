import { orderKeyBetween } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { createDoomDeck, openDoomDeck } from "./doom-deck-open.js"
import type { DeckRole } from "./doom-deck-types.js"
import { memoryDoomRemote, type DoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"

const id = doom.nodeId
const [deckNode, row, slide, card] = [id("s:1"), id("s:2"), id("s:3"), id("s:4")] as const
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
    { node: card, prop: "type", value: "frame" },
    { node: card, prop: "parent", value: at(slide) },
  ],
}

const rename = (name: string): doom.Write[] => [{ node: card, prop: "name", value: name }]

type Shared = DoomRemote & { role: DeckRole | null; edits: number }

function sharedAs(remote: DoomRemote, first: DeckRole): Shared {
  const owner = { ok: false, refusal: "owner" } as const
  const server: Shared = {
    role: first,
    edits: 0,
    create: (body) => remote.create(body),
    open: async (body) => {
      const opened = await remote.open(body)
      if (server.role === null) return owner
      return opened.ok ? { ...opened, role: server.role } : opened
    },
    edit: async (body) => {
      server.edits += 1
      return server.role === "can-view" || server.role === null ? owner : remote.edit(body)
    },
    since: async (body, signal) => {
      if (server.role === null) return owner
      const caught = await remote.since(body, signal)
      return caught.ok ? { ...caught, role: server.role } : caught
    },
  }
  return server
}

async function opened(server: DoomRemote, deck = "shared", storage = memoryStorage()) {
  const made = await createDoomDeck(memoryDoomRemote(start), deck)
  if (!made.ok) throw new Error("create")
  await server.create({ deck })
  const open = await openDoomDeck(server, deck, { storage, client: "tab" })
  if (!open.ok) throw new Error("open")
  return open.deck
}

describe("a deck opened with a role", () => {
  it("queues nothing for Can view: edits, undo and redo do nothing", async () => {
    const server = sharedAs(memoryDoomRemote(start), "can-view")
    const deck = await opened(server)
    expect(deck.role()).toBe("can-view")
    expect(deck.push(rename("Viewer"))).toEqual({ ok: true, unchanged: true })
    expect(deck.undo()).toEqual({ ok: false, reason: "nothing" })
    expect(deck.redo()).toEqual({ ok: false, reason: "nothing" })
    expect(deck.pending()).toEqual([])
    await deck.sync()
    expect(server.edits).toBe(0)
  })

  it("starts a device copy at the role it last knew, so an owner edits offline", async () => {
    const server = sharedAs(memoryDoomRemote(start), "can-edit")
    const storage = memoryStorage()
    await opened(server, "cached", storage)
    expect(storage.saved()?.role).toBe("can-edit")
    const again = await openDoomDeck(server, "cached", { storage, client: "tab" })
    if (!again.ok) throw new Error("open")
    expect(again.deck.role()).toBe("can-edit")
    expect(again.deck.push(rename("Offline")).ok).toBe(true)
  })

  it("starts a device copy with no role and nothing queued view-only, until the first catch-up names it", async () => {
    const server = sharedAs(memoryDoomRemote(start), "can-edit")
    const storage = memoryStorage()
    await opened(server, "unnamed", storage)
    const fold = storage.saved()?.fold
    await storage.drop()
    await storage.write({ ...(fold === undefined ? {} : { fold }), queue: [] })
    const again = await openDoomDeck(server, "unnamed", { storage, client: "tab" })
    if (!again.ok) throw new Error("open")
    expect(again.deck.role()).toBeUndefined()
    expect(again.deck.push(rename("Too early"))).toEqual({ ok: true, unchanged: true })
    expect(again.deck.pending()).toEqual([])
    await again.deck.catchUp()
    expect(again.deck.role()).toBe("can-edit")
    expect(again.deck.push(rename("Now")).ok).toBe(true)
  })

  it("drops an edit the server refuses after a downgrade, rolls back, turns view-only and says so once", async () => {
    const server = sharedAs(memoryDoomRemote(start), "can-edit")
    const deck = await opened(server)
    server.role = "can-view"
    expect(deck.push(rename("Lost")).ok).toBe(true)
    expect(doom.propOf(deck.view().nodes.get(card), "name")).toBe("Lost")
    await deck.sync()
    expect(deck.pending()).toEqual([])
    expect(deck.role()).toBe("can-view")
    expect(deck.lost()).toBe(1)
    expect(doom.propOf(deck.view().nodes.get(card), "name")).toBeUndefined()
    expect(server.edits).toBe(1)
    await deck.sync()
    expect(server.edits).toBe(1)
  })

  it("follows an upgrade from the catch-up without a reload", async () => {
    const server = sharedAs(memoryDoomRemote(start), "can-view")
    const deck = await opened(server)
    server.role = "can-edit"
    await deck.catchUp()
    expect(deck.role()).toBe("can-edit")
    expect(deck.push(rename("Upgraded")).ok).toBe(true)
    await deck.sync()
    expect(deck.pending()).toEqual([])
  })

  it("stops following when the person loses access", async () => {
    const server = sharedAs(memoryDoomRemote(start), "can-view")
    const deck = await opened(server)
    server.role = null
    expect(await deck.follow(new AbortController().signal)).toBe("gone")
  })
})

describe("role changes in one page session", () => {
  it("counts every refused change it drops, so a second downgrade is announced again", async () => {
    const server = sharedAs(memoryDoomRemote(start), "can-edit")
    const deck = await opened(server)
    server.role = "can-view"
    deck.push(rename("Lost1"))
    await deck.sync()
    expect(deck.lost()).toBe(1)
    server.role = "can-edit"
    await deck.catchUp()
    expect(deck.role()).toBe("can-edit")
    server.role = "can-view"
    deck.push(rename("Lost2"))
    await deck.sync()
    expect(deck.lost()).toBe(2)
    expect(deck.role()).toBe("can-view")
  })

  it("ignores a role from a catch-up answer older than one it already applied", async () => {
    const base = memoryDoomRemote(start)
    const server = sharedAs(base, "can-edit")
    const deck = await opened(server)
    let releaseSlow = () => {}
    const slowGate = new Promise<void>((resolve) => {
      releaseSlow = resolve
    })
    let calls = 0
    const plain = server.since
    server.since = async (body, signal) => {
      calls += 1
      if (calls === 1) {
        const answer = await plain(body, signal)
        await slowGate
        return answer.ok ? { ...answer, role: "can-edit" } : answer
      }
      return plain(body, signal)
    }
    const slow = deck.catchUp()
    server.role = "can-view"
    await deck.catchUp()
    expect(deck.role()).toBe("can-view")
    releaseSlow()
    await slow
    expect(deck.role()).toBe("can-view")
  })

  it("leaves without the view-only notice when access is gone, not lowered", async () => {
    const server = sharedAs(memoryDoomRemote(start), "can-edit")
    const deck = await opened(server)
    server.role = null
    deck.push(rename("Gone"))
    await deck.sync()
    expect(deck.lost()).toBe(0)
    expect(deck.pending()).toEqual([])
    expect(await deck.follow(new AbortController().signal)).toBe("gone")
  })
})
