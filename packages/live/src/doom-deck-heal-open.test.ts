import * as doom from "@airdesign/doom"
import { sharedFoldJson } from "@airdesign/doom/testing"
import { placementRules, startRules, style, variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"
import { openDoomDeck } from "./doom-deck-open.js"
import { type DoomRemote, memoryDoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"
import { card, deckNode, frame, slide, start, title, words } from "./testing/offline-tabs.js"

const wide = { w: 1920, h: 1080 }
const house = style("house")!.theme
const clinical = style("clinical")!.theme
const wanted = variablesOf(house, wide)
const old = variablesOf(clinical, wide)
const paint = (color: unknown) => [{ kind: "solid", color }]
const keys: doom.OrderKey[] = []
for (let at = 0; at < 4900; at += 1) keys.push(doom.orderKeyBetween(keys.at(-1) ?? null, null))

const fields = {
  radius: { node: frame, field: "radius", name: "radius.card" },
  stroke: { node: card, field: "strokes.0.color", name: "part.slice.series.10" },
  fill: { node: card, field: "fills.0.color", name: "part.slice.series.8" },
  size: { node: title, field: "text.spans.0.size", name: "part.status-mark.size" },
} as const

const inHouse = (writes: readonly doom.Write[]): doom.Edit => ({
  ...start,
  writes: [
    ...start.writes,
    { node: deckNode, prop: "theme", value: house },
    { node: deckNode, prop: "size", value: wide },
    ...writes,
  ],
})

const stale = inHouse([
  { node: frame, prop: "radius", value: old["radius.card"] },
  { node: frame, prop: "bound", value: { radius: "radius.card" } },
  { node: card, prop: "strokes", value: paint(old["part.slice.series.10"]) },
  { node: card, prop: "fills", value: paint(old["part.slice.series.8"]) },
  {
    node: card,
    prop: "bound",
    value: { "strokes.0.color": "part.slice.series.10", "fills.0.color": "part.slice.series.8" },
  },
  { node: title, prop: "text", value: { ...words("Mark"), spans: [{ end: 4, size: old["part.status-mark.size"] }] } },
  { node: title, prop: "bound", value: { "text.spans.0.size": "part.status-mark.size" } },
])

const lookOf = (fold: doom.Doom) => {
  const { theme, size, values } = doom.deckOf(fold)
  return variablesOf(theme, size, values)
}

const valueOf = (fold: doom.Doom, name: keyof typeof fields): unknown =>
  fields[name].field
    .split(".")
    .reduce<unknown>((at, key) => (at as Record<string, unknown> | undefined)?.[key], fold.nodes.get(fields[name].node))

const lookValue = (name: keyof typeof fields) => doom.boundValue(wanted, fields[name].name, fields[name].field)

async function staleDeck(first = stale) {
  const remote = memoryDoomRemote(first, undefined, { values: true })
  const made = await remote.create({ deck: "replay" })
  if (!made.ok) throw new Error(JSON.stringify(made))
  return remote
}

async function open(remote: DoomRemote, client: string) {
  let next = 0
  const opened = await openDoomDeck(remote, "replay", {
    once: () => `${client}-${(next += 1)}`,
    client,
    storage: memoryStorage(),
    pause: () => Promise.resolve(),
  })
  if (!opened.ok) throw new Error(JSON.stringify(opened))
  return opened.deck
}

async function settle(tab: Awaited<ReturnType<typeof open>>) {
  await tab.catchUp()
  expect(await tab.sync()).toEqual({ ok: true })
}

async function serverOf(remote: DoomRemote) {
  const answer = await remote.open({ deck: "replay" })
  if (!answer.ok) throw new Error("no deck")
  return answer.fold
}

it.each(Object.keys(fields) as (keyof typeof fields)[])(
  "a deck whose bound %s holds another style's value reads in the deck's style once a tab opens it",
  async (name) => {
    const remote = await staleDeck()
    expect(valueOf(await serverOf(remote), name)).not.toEqual(lookValue(name))
    const tab = await open(remote, "a")
    await settle(tab)
    const server = await serverOf(remote)
    expect(valueOf(server, name)).toEqual(lookValue(name))
    expect(doom.staleBindings(server, lookOf(server))).toEqual([])
    expect(sharedFoldJson(tab.view())).toEqual(sharedFoldJson(server))
    expect(tab.notices()).toEqual([])
  },
)

function counted(remote: DoomRemote, before?: () => Promise<void>) {
  const sent: doom.Edit[] = []
  let first = before
  const edit: DoomRemote["edit"] = async (body) => {
    sent.push(body.edit)
    const racing = first
    first = undefined
    await racing?.()
    return remote.edit(body)
  }
  return { sent, remote: { ...remote, edit } }
}

it("a field set by hand keeps its value while the bound fields beside it follow the style", async () => {
  const remote = await staleDeck(
    inHouse([
      { node: frame, prop: "radius", value: old["radius.card"] },
      { node: card, prop: "strokes", value: paint(old["part.slice.series.10"]) },
      { node: card, prop: "bound", value: { "strokes.0.color": "part.slice.series.10" } },
    ]),
  )
  const tab = await open(remote, "a")
  await settle(tab)
  const server = await serverOf(remote)
  expect(valueOf(server, "radius")).toBe(old["radius.card"])
  expect(valueOf(server, "stroke")).toBe(lookValue("stroke"))
  expect(doom.propOf(server.nodes.get(frame), "bound")).toBeUndefined()
})

it("a field bound to a value the deck sets takes the deck's value", async () => {
  const remote = await staleDeck()
  const writes = [{ node: deckNode, prop: "values.radius.card" as doom.PropName, value: 12 }]
  expect((await remote.edit({ deck: "replay", edit: { once: "own", author: start.author, writes } })).ok).toBe(true)
  expect(valueOf(await serverOf(remote), "radius")).toBe(old["radius.card"])
  const tab = await open(remote, "a")
  await settle(tab)
  expect(valueOf(await serverOf(remote), "radius")).toBe(12)
})

it("a value another writer sets while the heal is on its way wins, and the heal never paints over it", async () => {
  const remote = await staleDeck()
  const theirs = await open(remote, "b")
  const mine = await open(
    counted(remote, async () => {
      expect(theirs.push([{ node: frame, prop: "radius", value: 8 }]).ok).toBe(true)
      expect(await theirs.sync()).toEqual({ ok: true })
    }).remote,
    "a",
  )
  await settle(mine)
  await settle(theirs)
  const server = await serverOf(remote)
  expect(valueOf(server, "radius")).toBe(8)
  expect(doom.propOf(server.nodes.get(frame), "bound")).toBeUndefined()
  expect(doom.staleBindings(server, lookOf(server))).toEqual([])
  expect(sharedFoldJson(mine.view())).toEqual(sharedFoldJson(server))
  expect(sharedFoldJson(theirs.view())).toEqual(sharedFoldJson(server))
  expect([...mine.notices(), ...theirs.notices()]).toEqual([])
})

it("a block's link to its block stays as it was", async () => {
  const origin = { block: "card", props: {} }
  const remote = await staleDeck(
    inHouse([
      { node: frame, prop: "origin", value: origin },
      { node: frame, prop: "radius", value: old["radius.card"] },
      { node: frame, prop: "bound", value: { radius: "radius.card" } },
    ]),
  )
  const tab = await open(remote, "a")
  await settle(tab)
  const server = await serverOf(remote)
  expect(valueOf(server, "radius")).toBe(lookValue("radius"))
  expect(doom.propOf(server.nodes.get(frame), "origin")).toEqual(origin)
})

it("a deck with nothing out of step opens without sending anything", async () => {
  const { sent, remote } = counted(
    await staleDeck(
      inHouse([
        { node: frame, prop: "radius", value: wanted["radius.card"] },
        { node: frame, prop: "bound", value: { radius: "radius.card" } },
      ]),
    ),
  )
  const tab = await open(remote, "a")
  await settle(tab)
  await settle(tab)
  expect(sent).toEqual([])
})

it("a person who can only view a stale deck sends nothing and sees it as stored", async () => {
  const stored = await staleDeck()
  const viewing = <A extends { ok: boolean }>(answer: A) =>
    answer.ok ? { ...answer, role: "can-view" as const } : answer
  const { sent, remote } = counted({
    ...stored,
    open: async (body) => viewing(await stored.open(body)),
    since: async (body, signal) => viewing(await stored.since(body, signal)),
  })
  const tab = await open(remote, "a")
  await settle(tab)
  expect(tab.role()).toBe("can-view")
  expect(sent).toEqual([])
  expect(valueOf(tab.view(), "radius")).toBe(old["radius.card"])
  expect(tab.notices()).toEqual([])
})

it("ten tabs opening one stale deck at once heal it once and then stop", async () => {
  const remote = await staleDeck()
  const { sent, remote: watched } = counted(remote)
  const opened = await Promise.all(Array.from({ length: 10 }, (_, at) => open(watched, `t${String(at)}`)))
  await Promise.all(opened.map(settle))
  await Promise.all(opened.map(settle))
  const server = await serverOf(remote)
  expect(server.rev).toBe(2)
  expect(doom.staleBindings(server, lookOf(server))).toEqual([])
  expect(sent.length).toBeLessThanOrEqual(10)
  for (const tab of opened) {
    expect(sharedFoldJson(tab.view())).toEqual(sharedFoldJson(server))
    expect(tab.notices()).toEqual([])
  }
})

it("the heal is not a step the person undoes, and an agent's run undoes as before", async () => {
  const remote = await staleDeck()
  const run = { kind: "agent", id: "aira", run: "run-1" } as const
  for (const edit of [
    { once: "r1", author: run, phase: "start", writes: [{ node: card, prop: "name", value: "Agent card" }] },
    { once: "r2", author: run, phase: "stop", writes: [] },
  ] satisfies doom.Edit[])
    expect((await remote.edit({ deck: "replay", edit })).ok).toBe(true)
  const tab = await open(remote, "a")
  await settle(tab)
  expect(valueOf(tab.view(), "radius")).toBe(lookValue("radius"))
  expect(tab.undo()).toEqual({ ok: false, reason: "nothing" })
  expect((await tab.undoRun("run-1")).ok).toBe(true)
  expect(await tab.sync()).toEqual({ ok: true })
  const server = await serverOf(remote)
  expect(doom.propOf(server.nodes.get(card), "name")).toBeUndefined()
  expect(doom.staleBindings(server, lookOf(server))).toEqual([])
})

it("a deck of thousands of stale bound layers heals in pieces that each fit one request", async () => {
  const many = Array.from({ length: 4900 }, (_, at) => doom.nodeId(`m:${String(at)}`))
  const chars = "A sentence long enough that every heal write carries real weight. ".repeat(3)
  const writes = many.flatMap((node, at): doom.Write[] => [
    { node, prop: "type", value: "shape" },
    { node, prop: "parent", value: { id: slide, at: keys[at]! } },
    {
      node,
      prop: "text",
      value: { ...words(chars), spans: [{ end: chars.length, size: old["part.status-mark.size"] }] },
    },
    { node, prop: "bound", value: { "text.spans.0.size": "part.status-mark.size" } },
  ])
  const { sent, remote } = counted(await staleDeck(inHouse(writes)))
  const tab = await open(remote, "a")
  await settle(tab)
  const server = await serverOf(remote)
  expect(doom.staleBindings(server, lookOf(server))).toEqual([])
  expect(sent.length).toBeGreaterThan(1)
  for (const edit of sent) expect(doom.bytesOf(JSON.stringify({ deck: "replay", edit }))).toBeLessThan(doom.limits.body)
  expect(tab.notices()).toEqual([])
})

it("a block another tab inserts in another style's values while this tab is away reads in the deck's style once it catches up", async () => {
  const remote = await staleDeck(inHouse([]))
  const offline = { now: false }
  const reachable: DoomRemote = {
    ...remote,
    since: async (body, signal) => {
      if (offline.now) throw new TypeError("offline")
      return remote.since(body, signal)
    },
  }
  const tab = await open(reachable, "a")
  await settle(tab)
  offline.now = true
  const old: doom.Edit = {
    once: "old-tab",
    author: { kind: "person", id: "old" },
    writes: stale.writes.filter((write) => write.node === frame && write.prop !== "type" && write.prop !== "parent"),
  }
  expect(await remote.edit({ deck: "replay", edit: old })).toMatchObject({ ok: true })
  offline.now = false
  await settle(tab)
  const server = await serverOf(remote)
  expect(valueOf(server, "radius")).toBe(lookValue("radius"))
  expect(doom.staleBindings(server, lookOf(server))).toEqual([])
  expect(sharedFoldJson(tab.view())).toEqual(sharedFoldJson(server))
})

it("a layer a person's undo brings back inside a block after a style switch takes the style, and the block stays linked", async () => {
  const origin = { block: "card", props: {} }
  const remote = await staleDeck(
    inHouse([
      { node: frame, prop: "origin", value: origin },
      { node: card, prop: "parent", value: { id: frame, at: doom.orderKeyBetween(null, null) } },
      { node: card, prop: "radius", value: wanted["radius.card"] },
      { node: card, prop: "bound", value: { radius: "radius.card" } },
    ]),
  )
  const mine = await open(remote, "a")
  const theirs = await open(remote, "b")
  await settle(mine)
  expect(mine.push([{ node: card, prop: "parent", value: null }]).ok).toBe(true)
  await settle(mine)
  await settle(theirs)
  const switched = doom.intentWrites(theirs.view(), [{ op: "variables", theme: clinical }], {
    mint: theirs.mint,
    placement: placementRules,
    starts: startRules,
  })
  if ("refused" in switched) throw new Error(JSON.stringify(switched))
  expect(theirs.push(switched.writes).ok).toBe(true)
  await settle(theirs)
  await settle(mine)
  expect(mine.undo().ok).toBe(true)
  await settle(mine)
  await settle(mine)
  const server = await serverOf(remote)
  expect(doom.parentOf(server.nodes.get(card))?.id).toBe(frame)
  expect(doom.propOf(server.nodes.get(card), "radius")).toBe(old["radius.card"])
  expect(doom.staleBindings(server, lookOf(server))).toEqual([])
  expect(doom.propOf(server.nodes.get(frame), "origin")).toEqual(origin)
  expect(mine.notices()).toEqual([])
})
