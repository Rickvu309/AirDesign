import { orderKeyBetween } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import { afterEach, expect, it, vi } from "vitest"
import { createDoomDeck } from "./doom-deck-open.js"
import { memoryDoomRemote, type DoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"

const id = doom.nodeId
const [deckNode, row, slide, card] = [id("o:1"), id("o:2"), id("o:3"), id("o:4")] as const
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

const network = new EventTarget()

afterEach(() => {
  vi.unstubAllGlobals()
})

function cuttable(remote: DoomRemote) {
  const link = { down: true }
  const reached = <T>(call: () => Promise<T>) => (link.down ? Promise.reject(new TypeError("offline")) : call())
  const door: DoomRemote = {
    ...remote,
    since: (body, signal) => reached(() => remote.since(body, signal)),
    edit: (body) => reached(() => remote.edit(body)),
  }
  return { link, door }
}

function untilWoken() {
  const asked: number[] = []
  const pause = (ms: number, signal?: AbortSignal) => {
    asked.push(ms)
    return new Promise<void>((resolve) => signal?.addEventListener("abort", () => resolve(), { once: true }))
  }
  return { asked, pause }
}

async function offlineDeck() {
  vi.stubGlobal("addEventListener", network.addEventListener.bind(network))
  vi.stubGlobal("removeEventListener", network.removeEventListener.bind(network))
  const remote = memoryDoomRemote(start)
  const { link, door } = cuttable(remote)
  link.down = false
  const { asked, pause } = untilWoken()
  const made = await createDoomDeck(door, "online", { client: "tab", storage: memoryStorage(), pause })
  if (!made.ok) throw new Error(JSON.stringify(made))
  link.down = true
  const stop = new AbortController()
  const following = made.deck.follow(stop.signal)
  await vi.waitFor(() => expect(asked).toHaveLength(1))
  const typed = made.deck.push([{ node: card, prop: "name", value: "Typed offline" }])
  if (!typed.ok) throw new Error(JSON.stringify(typed))
  expect(await made.deck.sync()).toEqual({ ok: false, reason: "offline" })
  return { deck: made.deck, remote, link, asked, stop, following }
}

const nameOn = async (remote: DoomRemote) => {
  const stored = await remote.open({ deck: "online" })
  if (!stored.ok) throw new Error(JSON.stringify(stored))
  return (stored.fold.nodes.get(card) as { name?: string }).name
}

it("sends an edit made offline as soon as the browser says the link is back, without waiting out the retry pause", async () => {
  const { deck, remote, link, asked, stop, following } = await offlineDeck()
  link.down = false
  expect(await nameOn(remote)).toBeUndefined()

  network.dispatchEvent(new Event("online"))

  await vi.waitFor(() => expect(deck.pending()).toEqual([]))
  expect(await nameOn(remote)).toBe("Typed offline")
  expect(asked).toEqual([2_000])
  stop.abort()
  expect(await following).toBe("stopped")
})

it("keeps waiting out the pause when the browser says it is back but AirDesign still is not reached", async () => {
  const { deck, asked, stop, following } = await offlineDeck()

  network.dispatchEvent(new Event("online"))

  await vi.waitFor(() => expect(asked).toEqual([2_000, 2_000]))
  expect(deck.pending()).toHaveLength(1)
  stop.abort()
  expect(await following).toBe("stopped")
})

it("asks at once when a person comes back to a tab whose held read is old, and leaves a fresh one alone", async () => {
  vi.stubGlobal("addEventListener", network.addEventListener.bind(network))
  vi.stubGlobal("removeEventListener", network.removeEventListener.bind(network))
  const page = { visibilityState: "hidden" }
  vi.stubGlobal("document", page)
  const shared = memoryDoomRemote(start)
  const line = { dead: false }
  const asked: (boolean | undefined)[] = []
  const remote: DoomRemote = {
    ...shared,
    since: (body, signal) => {
      asked.push(body.wait)
      const silent = line.dead && body.wait === true
      if (!silent) return shared.since(body, signal)
      return new Promise((_, reject) => signal?.addEventListener("abort", () => reject(signal.reason)))
    },
  }
  let clock = 1_000_000
  const options = { client: "tab", storage: memoryStorage(), now: () => clock }
  line.dead = true
  const made = await createDoomDeck(remote, "online", options)
  if (!made.ok) throw new Error(JSON.stringify(made))
  const stop = new AbortController()
  const following = made.deck.follow(stop.signal)
  await vi.waitFor(() => expect(asked).toEqual([false, true]))
  const other = { once: "theirs", author: { kind: "person", id: "other" } } as const
  await shared.edit({ deck: "online", edit: { ...other, writes: [{ node: card, prop: "name", value: "Theirs" }] } })

  const seen = async (state: string) => {
    page.visibilityState = state
    network.dispatchEvent(new Event("visibilitychange"))
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  clock += 5_000
  await seen("visible")
  clock += 3_600_000
  await seen("hidden")
  expect(asked).toEqual([false, true])
  await seen("visible")
  await vi.waitFor(() => expect(asked).toEqual([false, true, false, true]))
  expect(doom.propOf(made.deck.view().nodes.get(card), "name")).toBe("Theirs")
  stop.abort()
  expect(await following).toBe("stopped")
})

it("lets a catch-up that is still arriving finish when a person comes back to the tab", async () => {
  vi.stubGlobal("addEventListener", network.addEventListener.bind(network))
  vi.stubGlobal("removeEventListener", network.removeEventListener.bind(network))
  vi.stubGlobal("document", { visibilityState: "visible" })
  const shared = memoryDoomRemote(start)
  const asked: { readonly wait: boolean | undefined; readonly signal: AbortSignal | undefined }[] = []
  let arrive = () => {}
  const arrived = new Promise<void>((resolve) => (arrive = resolve))
  const remote: DoomRemote = {
    ...shared,
    since: async (body, signal) => {
      asked.push({ wait: body.wait, signal })
      if (body.wait !== true) await arrived
      return shared.since(body, signal)
    },
  }
  let clock = 1_000_000
  const made = await createDoomDeck(remote, "online", { client: "tab", storage: memoryStorage(), now: () => clock })
  if (!made.ok) throw new Error(JSON.stringify(made))
  const other = { once: "theirs", author: { kind: "person", id: "other" } } as const
  await shared.edit({ deck: "online", edit: { ...other, writes: [{ node: card, prop: "name", value: "Theirs" }] } })
  const stop = new AbortController()
  const following = made.deck.follow(stop.signal)
  await vi.waitFor(() => expect(asked).toHaveLength(1))
  for (let back = 0; back < 3; back += 1) {
    clock += 20_000
    network.dispatchEvent(new Event("visibilitychange"))
  }
  expect(asked[0]?.signal?.aborted).toBe(false)
  arrive()
  await vi.waitFor(() => expect(asked.map(({ wait }) => wait)).toEqual([false, true]))
  expect(doom.propOf(made.deck.view().nodes.get(card), "name")).toBe("Theirs")
  stop.abort()
  expect(await following).toBe("stopped")
})
