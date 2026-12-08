import { orderKeyBetween } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import { expect, it, vi } from "vitest"
import { createDoomDeck, openDoomDeck } from "./doom-deck-open.js"
import { memoryDoomRemote, type DoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"
import { openDoomView } from "./doom-view.js"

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

type Deployed = DoomRemote & { newer: boolean; asked: number }

const newer = { ok: false, refusal: "newer" } as const

function deployedLater(remote: DoomRemote): Deployed {
  const server: Deployed = {
    newer: false,
    asked: 0,
    create: (body) => remote.create(body),
    open: async (body) => {
      server.asked += 1
      const answer = await remote.open(body)
      return server.newer ? newer : answer
    },
    edit: async (body) => {
      server.asked += 1
      const answer = await remote.edit(body)
      return server.newer ? newer : answer
    },
    since: async (body, signal) => {
      server.asked += 1
      const answer = await remote.since(body, signal)
      return server.newer ? newer : answer
    },
  }
  return server
}

it("stops at newer code's answer, keeps the edit it could not confirm, and sends it after the reload", async () => {
  const shared = memoryDoomRemote(start)
  const old = deployedLater(shared)
  const storage = memoryStorage()
  const made = await createDoomDeck(old, "deployed", { client: "a", storage })
  if (!made.ok) throw new Error("create")
  const deck = made.deck
  expect(deck.newer()).toBe(false)
  old.newer = true
  const pushed = deck.push([{ node: card, prop: "name", value: "Kept" }])
  if (!pushed.ok || !("once" in pushed)) throw new Error("push")
  await deck.sync()
  expect(deck.newer()).toBe(true)
  expect(await deck.saved()).toBe(true)
  expect(deck.pending().map((edit) => edit.once)).toEqual([pushed.once])
  const stop = new AbortController()
  expect(await deck.follow(stop.signal)).toBe("newer")
  const asked = old.asked
  expect(await deck.sync()).toEqual({ ok: false, reason: "blocked", refusal: "newer" })
  expect(old.asked).toBe(asked)

  const reloaded = await openDoomDeck(shared, "deployed", { client: "a", storage })
  if (!reloaded.ok) throw new Error("reopen")
  expect(await reloaded.deck.sync()).toEqual({ ok: true })
  expect(reloaded.deck.newer()).toBe(false)
  expect(reloaded.deck.pending()).toEqual([])
  const fold = await shared.open({ deck: "deployed" })
  if (!fold.ok) throw new Error("read")
  expect(fold.fold.nodes.get(card)).toMatchObject({ name: "Kept" })
  expect([...fold.fold.onces.keys()].filter((once) => once === pushed.once)).toHaveLength(1)
})

it("refuses to open a deck newer code answers for when the device holds no copy of it", async () => {
  const shared = memoryDoomRemote(start)
  await shared.create({ deck: "opened-late" })
  const old = deployedLater(shared)
  old.newer = true
  expect(await openDoomDeck(old, "opened-late", { client: "a", storage: memoryStorage() })).toEqual(newer)
})

it("never stops a tab on current code", async () => {
  const shared = memoryDoomRemote(start)
  const made = await createDoomDeck(deployedLater(shared), "current", { client: "a", storage: memoryStorage() })
  if (!made.ok) throw new Error("create")
  made.deck.push([{ node: card, prop: "name", value: "Sent" }])
  expect(await made.deck.sync()).toEqual({ ok: true })
  expect(made.deck.newer()).toBe(false)
})

it("stops a read-only view at newer code's answer instead of asking again", async () => {
  const shared = memoryDoomRemote(start)
  await shared.create({ deck: "viewed" })
  const old = deployedLater(shared)
  const opened = await openDoomView(old, "viewed")
  if (!opened.ok) throw new Error("open")
  old.newer = true
  const stop = new AbortController()
  expect(await opened.deck.follow(stop.signal)).toBe("newer")
  expect(old.asked).toBe(2)
})

it("answers saved only after the device has written the last edit, and says so when it could not", async () => {
  const shared = memoryDoomRemote(start)
  const old = deployedLater(shared)
  const device = memoryStorage()
  const held: (() => void)[] = []
  let refuse = false
  const storage = {
    ...device,
    write: (changed: Parameters<typeof device.write>[0]) =>
      new Promise<void>((done, failed) => {
        held.push(() => (refuse ? failed(new Error("full")) : void device.write(changed).then(done)))
      }),
  }
  const made = createDoomDeck(old, "slow", { client: "a", storage })
  await new Promise((done) => setTimeout(done, 0))
  for (let write = held.shift(); write !== undefined; write = held.shift()) write()
  const opened = await made
  if (!opened.ok) throw new Error("create")
  old.newer = true
  const pushed = opened.deck.push([{ node: card, prop: "name", value: "Slow" }])
  if (!pushed.ok || !("once" in pushed)) throw new Error("push")
  await opened.deck.sync()
  let answered: boolean | undefined
  void opened.deck.saved().then((kept) => {
    answered = kept
  })
  await new Promise((done) => setTimeout(done, 0))
  expect(answered).toBeUndefined()
  expect(device.saved()?.queue.map((each) => each.edit.once)).not.toContain(pushed.once)
  for (let write = held.shift(); write !== undefined; write = held.shift()) write()
  await vi.waitFor(() => expect(answered).toBe(true))
  expect(device.saved()?.queue.map((each) => each.edit.once)).toContain(pushed.once)
  refuse = true
  opened.deck.push([{ node: card, prop: "name", value: "Lost" }])
  const failing = opened.deck.saved()
  for (let write = held.shift(); write !== undefined; write = held.shift()) write()
  expect(await failing).toBe(false)
})
