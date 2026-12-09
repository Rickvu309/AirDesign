import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { createDoomDeck, openDoomDeck } from "./doom-deck-open.js"
import type { DoomDeck } from "./doom-deck-types.js"
import { type DoomRemote, memoryDoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"

const id = doom.nodeId
const [deckNode, row, slide, card] = [id("r:1"), id("r:2"), id("r:3"), id("r:4")] as const
const at = (parent: doom.NodeId) => ({ id: parent, at: doom.orderKeyBetween(null, null) })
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
    { node: card, prop: "name", value: "Card" },
  ],
}

type Plan = { ahead: ("cursor" | "offline" | (() => void))[]; page: number; reads: number[]; sends: number }

function planned(remote: DoomRemote, plan: Plan): DoomRemote {
  return {
    ...remote,
    async edit(body) {
      if (plan.sends === 0) throw new TypeError("offline")
      plan.sends -= 1
      return remote.edit(body)
    },
    async since(body, signal) {
      const next = plan.ahead.shift()
      if (next === "cursor") return { ok: false, refusal: "cursor" }
      if (typeof next === "function") next()
      if (next === "offline" || typeof next === "function") throw new TypeError("offline")
      plan.reads.push(body.rev)
      const answer = await remote.since(body, signal)
      return answer.ok ? { ...answer, edits: answer.edits.slice(0, plan.page) } : answer
    },
  }
}

async function tabs(page = Number.POSITIVE_INFINITY, first = start) {
  const remote = memoryDoomRemote(first)
  const plan: Plan = { ahead: [], page, reads: [], sends: 0 }
  const storage = memoryStorage()
  let next = 0
  const created = await createDoomDeck(remote, "reopen", { client: "z", storage: memoryStorage() })
  if (!created.ok) throw new Error("create")
  const open = async () => {
    const tab = await openDoomDeck(planned(remote, plan), "reopen", {
      once: () => `a-${String((next += 1))}`,
      client: "a",
      storage,
      pause: () => Promise.resolve(),
    })
    if (!tab.ok) throw new Error("open")
    return tab
  }
  const opened = await open()
  let others = 0
  const other = async (name: string) => {
    const edit: doom.Edit = {
      once: `b-${String((others += 1))}`,
      author: { kind: "person", id: "b" },
      writes: [{ node: card, prop: "name", value: name }],
    }
    expect(await remote.edit({ deck: opened.deck.deck, edit })).toMatchObject({ ok: true })
  }
  const onServer = async () => {
    const stored = await remote.open({ deck: opened.deck.deck })
    if (!stored.ok) throw new Error("open")
    return stored.fold.nodes.get(card)
  }
  const nameOnServer = async () => doom.propOf(await onServer(), "name")
  const reload = async () => (await open()).deck
  const valued = async (value: number) => {
    const edit: doom.Edit = {
      once: `v-${String((others += 1))}`,
      author: { kind: "person", id: "c" },
      writes: [{ node: deckNode, prop: "values.radius.card" as never, value }],
    }
    const landed = await remote.edit({ deck: opened.deck.deck, edit })
    expect(landed, JSON.stringify(landed)).toMatchObject({ ok: true })
  }
  return { mine: opened.deck, plan, other, valued, nameOnServer, onServer, reload }
}

const rename = (mine: DoomDeck, name: string) =>
  expect(mine.push([{ node: card, prop: "name", value: name }]).ok).toBe(true)

async function send(mine: DoomDeck, plan: Plan, ahead: Plan["ahead"] = []) {
  plan.sends += 1
  plan.ahead.push(...ahead)
  await mine.sync()
}

it("puts back another tab's name on Ctrl+Z when the tab learns its rename landed by reopening the deck", async () => {
  const { mine, plan, other, nameOnServer } = await tabs()
  await other("Theirs")
  rename(mine, "Mine")
  await send(mine, plan, ["cursor"])
  expect(await nameOnServer()).toBe("Mine")
  expect(mine.undo().ok).toBe(true)
  await send(mine, plan)
  expect(await nameOnServer()).toBe("Theirs")
})

it("reads past another writer's deck value in the edits it missed, so Ctrl+Z puts back the name the server held", async () => {
  const { mine, plan, other, valued, nameOnServer } = await tabs()
  await valued(14)
  await other("Theirs")
  rename(mine, "Mine")
  await send(mine, plan, ["cursor"])
  expect(await nameOnServer()).toBe("Mine")
  expect(mine.undo().ok).toBe(true)
  await send(mine, plan)
  expect(await nameOnServer()).toBe("Theirs")
  expect(doom.deckNode(mine.view())?.values).toEqual({ "radius.card": 14 })
})

it("reads the edits it missed across several pages of the log, and only once", async () => {
  const { mine, plan, other, nameOnServer } = await tabs(1)
  for (const name of ["One", "Two", "Three", "Theirs"]) await other(name)
  rename(mine, "Mine")
  plan.ahead.push("cursor")
  await send(mine, plan)
  expect(plan.reads).toEqual([1, 2, 3, 4, 5])
  expect(mine.undo().ok).toBe(true)
  await send(mine, plan)
  expect(await nameOnServer()).toBe("Theirs")
})

it("turns a queued Ctrl+Z into the name the server held when the tab learns its rename landed by reopening", async () => {
  const { mine, plan, other, nameOnServer } = await tabs()
  await other("Theirs")
  rename(mine, "Mine")
  expect(mine.undo().ok).toBe(true)
  plan.sends = 2
  plan.ahead.push("cursor")
  await mine.sync()
  expect(await nameOnServer()).toBe("Theirs")
})

it("keeps redo and undo again on what the server held after the tab reopens", async () => {
  const { mine, plan, other, nameOnServer } = await tabs()
  await other("Theirs")
  rename(mine, "Mine")
  await send(mine, plan, ["cursor"])
  for (const [turn, name] of [
    [mine.undo, "Theirs"],
    [mine.redo, "Mine"],
    [mine.undo, "Theirs"],
  ] as const) {
    expect(turn().ok).toBe(true)
    await send(mine, plan)
    expect(await nameOnServer()).toBe(name)
  }
})

it("tells the person it cannot undo a rename, and writes nothing, when the tab cannot read what it missed", async () => {
  const { mine, plan, other, nameOnServer } = await tabs()
  const edit = { node: slide, prop: "name" as const, value: "Older" }
  expect(mine.push([edit]).ok).toBe(true)
  await send(mine, plan)
  await other("Theirs")
  rename(mine, "Mine")
  await send(mine, plan, ["cursor", "offline"])
  expect(mine.undo()).toEqual({ ok: false, reason: "changed" })
  await send(mine, plan)
  expect(await nameOnServer()).toBe("Mine")
  expect(mine.undo().ok).toBe(true)
  await send(mine, plan)
  expect(await nameOnServer()).toBe("Mine")
  expect(doom.propOf(mine.view().nodes.get(slide), "name")).toBeUndefined()
})

it("sets a queued Ctrl+Z aside, and writes nothing, when the tab cannot read what it missed", async () => {
  const { mine, plan, other, nameOnServer } = await tabs()
  await other("Theirs")
  rename(mine, "Mine")
  expect(mine.undo().ok).toBe(true)
  plan.sends = 2
  plan.ahead.push("cursor", "offline")
  await mine.sync()
  await mine.sync()
  expect(await nameOnServer()).toBe("Mine")
  expect(mine.pending()).toEqual([])
  expect(mine.notices().map((notice) => notice.refused)).toEqual(["stale"])
})

it("reads only the edits it missed, once, when a reloaded tab with a queued Ctrl+Z reopens", async () => {
  const { mine, plan, other, nameOnServer, reload } = await tabs(1)
  for (const name of ["One", "Two", "Three"]) await other(name)
  rename(mine, "Mine")
  const undone = mine.undo()
  if (!undone.ok) throw new Error("undo")
  await undone.saved
  const again = await reload()
  await other("Theirs")
  plan.sends = 2
  plan.ahead.push("cursor")
  await again.sync()
  expect(await nameOnServer()).toBe("Theirs")
  expect(plan.reads).toEqual([1, 2, 3, 4, 5, 6])
})

it("sets aside a Ctrl+Z pressed while the tab reads what it missed, when that read fails", async () => {
  const { mine, plan, other, nameOnServer } = await tabs()
  await other("Theirs")
  rename(mine, "Mine")
  await send(mine, plan, ["cursor", () => expect(mine.undo().ok).toBe(true)])
  plan.sends = 1
  await mine.sync()
  expect(await nameOnServer()).toBe("Mine")
  expect(mine.pending()).toEqual([])
  expect(mine.notices().map((notice) => notice.refused)).toEqual(["stale"])
})

it("puts a block's name and its mark back together on Ctrl+Z and Ctrl+Shift+Z after the tab reopens", async () => {
  const block: doom.Edit = {
    ...start,
    writes: [
      ...start.writes,
      { node: card, prop: "origin", value: { block: "kpi", props: {} } },
      { node: card, prop: "hand.block" as never, value: true },
    ],
  }
  const { mine, plan, other, onServer } = await tabs(Number.POSITIVE_INFINITY, block)
  await other("Theirs")
  rename(mine, "Mine")
  await send(mine, plan, ["cursor"])
  const shown = async () => {
    const node = await onServer()
    return [doom.propOf(node, "name"), doom.propOf(node, "hand")]
  }
  expect(await shown()).toEqual(["Mine", { block: true, name: true }])
  expect(mine.undo().ok).toBe(true)
  await send(mine, plan)
  expect(await shown()).toEqual(["Theirs", { block: true }])
  expect(mine.redo().ok).toBe(true)
  await send(mine, plan)
  expect(await shown()).toEqual(["Mine", { block: true, name: true }])
})
