import * as doom from "@airdesign/doom"
import { placement, starts, testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"
import { createDoomDeck, openDoomDeck } from "./doom-deck-open.js"
import type { DoomDeck } from "./doom-deck.js"
import { type DoomRemote, memoryDoomRemote } from "./doom-remote.js"
import { type DoomStorage, memoryStorage } from "./doom-storage.js"
import { card, deckNode, slide, start, words } from "./testing/offline-tabs.js"

const sized = (y: number) => ({ x: 0, y, w: 300, h: 80, rotation: 0, flipH: false, flipV: false })

const kpi: doom.TreeNode = {
  type: "frame",
  name: "KPI",
  props: { box: sized(0), origin: { block: "kpi", props: { value: "42" } } },
  children: [
    { type: "shape", name: "Value", props: { box: sized(0), text: words("42") } },
    { type: "shape", name: "Label", props: { box: sized(100), text: words("Revenue") } },
  ],
}

const styled: doom.Edit = {
  ...start,
  writes: [
    ...start.writes,
    { node: deckNode, prop: "theme", value: testTheme },
    { node: deckNode, prop: "size", value: { w: 1920, h: 1080 } },
  ],
}

function pages() {
  const remote = memoryDoomRemote(styled)
  const sends = { open: true }
  const page = (dead: { gone: boolean }): DoomRemote => ({
    ...remote,
    async edit(body) {
      if (dead.gone || !sends.open) throw new TypeError("offline")
      return remote.edit(body)
    },
    async since(body, signal) {
      if (dead.gone) throw new TypeError("offline")
      return remote.since(body, signal)
    },
  })
  const join = async (client: string, how: "create" | "open", storage: DoomStorage, wire: DoomRemote) => {
    let next = 0
    const opened = await (how === "create" ? createDoomDeck : openDoomDeck)(wire, "replay", {
      once: () => `${client}-${String((next += 1))}`,
      client,
      storage,
      pause: () => Promise.resolve(),
    })
    if (!opened.ok) throw new Error(JSON.stringify(opened))
    return opened.deck
  }
  return { remote, sends, page, join }
}

async function settle(...decks: readonly DoomDeck[]) {
  for (const deck of decks) await deck.sync()
  for (const deck of decks) await deck.catchUp()
}

it("keeps a chart another tab detached when a page reloads with an undo of the person's detach still waiting", async () => {
  const { remote, sends, page, join } = pages()
  const device = memoryStorage()
  const first = { gone: false }
  const mine = await join("a", "create", device, page(first))
  const theirs = await join("b", "open", memoryStorage(), remote)
  const pasted = doom.intentWrites(mine.view(), [{ op: "paste", piece: kpi, parent: slide }], {
    mint: mine.mint,
    placement,
    starts,
  })
  if ("refused" in pasted) throw new Error(JSON.stringify(pasted))
  expect(mine.push(pasted.writes).ok).toBe(true)
  await settle(mine, theirs)
  const root = doom.childrenOf(mine.view(), slide).at(-1)!.id
  const label = doom.childrenOf(mine.view(), root).find((child) => doom.propOf(child, "name") === "Label")!.id

  sends.open = false
  expect(mine.push([{ node: label, prop: "parent", value: null }]).ok).toBe(true)
  const undone = mine.undo()
  expect(undone.ok).toBe(true)
  expect(theirs.push([{ node: root, prop: "opacity", value: 0.5 }]).ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  await mine.saved()

  first.gone = true
  sends.open = true
  const again = await join("a", "open", device, page({ gone: false }))
  await settle(again, theirs)

  const stored = await remote.open({ deck: "replay" })
  if (!stored.ok) throw new Error(JSON.stringify(stored))
  const held = stored.fold.nodes.get(root)
  expect(doom.propOf(held, "opacity")).toBe(0.5)
  expect(doom.propOf(held, "origin")).toBeUndefined()
  expect(doom.parentOf(stored.fold.nodes.get(label))?.id).toBe(root)
  expect(again.notices()).toEqual([])
})

it("puts back what the server held before the person's rename when the page reloads with the rename and its undo waiting", async () => {
  const { remote, sends, page, join } = pages()
  const device = memoryStorage()
  const first = { gone: false }
  const mine = await join("a", "create", device, page(first))
  const theirs = await join("b", "open", memoryStorage(), remote)
  await settle(mine, theirs)
  sends.open = false
  expect(mine.push([{ node: card, prop: "name", value: "Mine" }]).ok).toBe(true)
  expect(theirs.push([{ node: card, prop: "name", value: "Theirs" }]).ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  await mine.catchUp()
  expect(mine.undo().ok).toBe(true)
  await mine.saved()

  first.gone = true
  sends.open = true
  const again = await join("a", "open", device, page({ gone: false }))
  await settle(again, theirs)

  const stored = await remote.open({ deck: "replay" })
  if (!stored.ok) throw new Error(JSON.stringify(stored))
  expect(doom.propOf(stored.fold.nodes.get(card), "name")).toBe("Theirs")
  expect(doom.propOf(again.view().nodes.get(card), "name")).toBe("Theirs")
  expect(again.notices()).toEqual([])
})

it("takes back a pasted block when the paste landed and the page reloaded with its undo still waiting", async () => {
  const { remote, page, join } = pages()
  const device = memoryStorage()
  const first = { gone: false }
  const through = page(first)
  const gate = { allow: 0, closed: false }
  const wire: DoomRemote = {
    ...through,
    async edit(body) {
      if (gate.closed && gate.allow <= 0) throw new TypeError("offline")
      gate.allow -= 1
      return through.edit(body)
    },
  }
  const mine = await join("a", "create", device, wire)
  await settle(mine)
  gate.closed = true
  const pasted = doom.intentWrites(mine.view(), [{ op: "paste", piece: kpi, parent: slide }], {
    mint: mine.mint,
    placement,
    starts,
  })
  if ("refused" in pasted) throw new Error(JSON.stringify(pasted))
  expect(mine.push(pasted.writes).ok).toBe(true)
  const root = doom.childrenOf(mine.view(), slide).at(-1)!.id
  expect(mine.undo().ok).toBe(true)
  gate.allow = 1
  await mine.sync()
  await mine.catchUp()
  expect(mine.pending()).toHaveLength(1)
  await mine.saved()

  first.gone = true
  const again = await join("a", "open", device, page({ gone: false }))
  await settle(again)

  const stored = await remote.open({ deck: "replay" })
  if (!stored.ok) throw new Error(JSON.stringify(stored))
  expect(doom.parentOf(stored.fold.nodes.get(root)) ?? null).toBeNull()
  expect(again.pending()).toEqual([])
  expect(again.notices()).toEqual([])
})

async function undoneDetach(reload: boolean) {
  const { remote, page, join } = pages()
  const device = memoryStorage()
  const first = { gone: false }
  const through = page(first)
  const gate = { allow: 0, closed: false, caught: false }
  const wire: DoomRemote = {
    ...through,
    async edit(body) {
      if (gate.closed && gate.allow <= 0) throw new TypeError("offline")
      gate.allow -= 1
      return through.edit(body)
    },
    async since(body, signal) {
      if (gate.closed && gate.allow <= 0 && !gate.caught) throw new TypeError("offline")
      return through.since(body, signal)
    },
  }
  const mine = await join("a", "create", device, wire)
  const theirs = await join("b", "open", memoryStorage(), remote)
  const pasted = doom.intentWrites(mine.view(), [{ op: "paste", piece: kpi, parent: slide }], {
    mint: mine.mint,
    placement,
    starts,
  })
  if ("refused" in pasted) throw new Error(JSON.stringify(pasted))
  expect(mine.push(pasted.writes).ok).toBe(true)
  await settle(mine, theirs)
  const root = doom.childrenOf(mine.view(), slide).at(-1)!.id
  const label = doom.childrenOf(mine.view(), root).find((child) => doom.propOf(child, "name") === "Label")!.id

  gate.closed = true
  expect(mine.push([{ node: label, prop: "parent", value: null }]).ok).toBe(true)
  expect(mine.undo().ok).toBe(true)
  const next = { ...kpi, props: { ...kpi.props, origin: { block: "kpi", props: { value: "57" } } } }
  const rebuild = doom.intentWrites(theirs.view(), [{ op: "rebuild", target: root, base: kpi, next }], {
    mint: theirs.mint,
    placement,
    starts,
  })
  if ("refused" in rebuild) throw new Error(JSON.stringify(rebuild))
  expect(theirs.push(rebuild.writes).ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  gate.allow = 1
  await mine.sync()
  gate.caught = true
  await mine.catchUp()
  gate.caught = false
  expect(mine.pending()).toHaveLength(1)
  await mine.saved()

  let tab = mine
  if (reload) {
    first.gone = true
    tab = await join("a", "open", device, page({ gone: false }))
  } else gate.closed = false
  await settle(tab, theirs)
  const stored = await remote.open({ deck: "replay" })
  if (!stored.ok) throw new Error(JSON.stringify(stored))
  return { stored: stored.fold, root, label, notices: tab.notices() }
}

it("links a chart again with another writer's data when the page reloads with an undo of the person's detach waiting", async () => {
  const kept = await undoneDetach(false)
  const reloaded = await undoneDetach(true)
  expect(doom.parentOf(kept.stored.nodes.get(kept.label))?.id).toBe(kept.root)
  expect(doom.propOf(kept.stored.nodes.get(kept.root), "origin")).toEqual({ block: "kpi", props: { value: "57" } })
  expect(doom.parentOf(reloaded.stored.nodes.get(reloaded.label))?.id).toBe(reloaded.root)
  expect(doom.propOf(reloaded.stored.nodes.get(reloaded.root), "origin")).toEqual({
    block: "kpi",
    props: { value: "57" },
  })
  expect(reloaded.notices).toEqual(kept.notices)
})
