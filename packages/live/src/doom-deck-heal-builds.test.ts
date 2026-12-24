import * as doom from "@airdesign/doom"
import { style, variablesOf } from "@airdesign/taste"
import { expect, it, vi } from "vitest"
import { openDoomDeck } from "./doom-deck-open.js"
import { type DoomRemote, memoryDoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"
import { card, deckNode, frame, start } from "./testing/offline-tabs.js"

const wide = { w: 1920, h: 1080, product: "deck" as const }
const house = style("house")!.theme
const clinical = style("clinical")!.theme
const old = variablesOf(clinical, wide)

const stale: doom.Edit = {
  ...start,
  writes: [
    ...start.writes,
    { node: deckNode, prop: "theme", value: house },
    ...doom.sizeWrites(deckNode, wide),
    { node: frame, prop: "radius", value: old["radius.card"] },
    { node: frame, prop: "bound", value: { radius: "radius.card" } },
  ],
}

type Opener = typeof openDoomDeck

async function open(opener: Opener, remote: DoomRemote, client: string) {
  let next = 0
  const opened = await opener(remote, "replay", {
    once: () => `${client}-${(next += 1)}`,
    client,
    storage: memoryStorage(),
    pause: () => Promise.resolve(),
  })
  if (!opened.ok) throw new Error(JSON.stringify(opened))
  return opened.deck
}

it("two tabs on builds whose style gives a different card radius each heal once and stop instead of healing each other forever", async () => {
  vi.resetModules()
  vi.doMock("@airdesign/taste", async (real: () => Promise<typeof import("@airdesign/taste")>) => {
    const taste = await real()
    return {
      ...taste,
      variablesOf: (...args: Parameters<typeof taste.variablesOf>) => ({
        ...taste.variablesOf(...args),
        "radius.card": 17,
      }),
    }
  })
  const other = (await import("./doom-deck-open.js")).openDoomDeck
  vi.doUnmock("@airdesign/taste")
  const memory = memoryDoomRemote(stale)
  const made = await memory.create({ deck: "replay" })
  if (!made.ok) throw new Error(JSON.stringify(made))
  const sent: string[] = []
  const remote: DoomRemote = {
    ...memory,
    edit: async (body) => {
      sent.push(body.edit.once)
      return memory.edit(body)
    },
  }
  const a = await open(openDoomDeck, remote, "a")
  const b = await open(other, remote, "b")
  for (let round = 0; round < 20; round += 1) {
    await a.catchUp()
    await a.sync()
    await b.catchUp()
    await b.sync()
  }
  expect(sent).toEqual(["a-1", "b-1"])
})

it("a field marked as set by hand in one tab starts no heal in either tab, on builds whose style gives a different radius", async () => {
  vi.resetModules()
  vi.doMock("@airdesign/taste", async (real: () => Promise<typeof import("@airdesign/taste")>) => {
    const taste = await real()
    return {
      ...taste,
      variablesOf: (...args: Parameters<typeof taste.variablesOf>) => ({
        ...taste.variablesOf(...args),
        "radius.card": 17,
      }),
    }
  })
  const other = (await import("./doom-deck-open.js")).openDoomDeck
  vi.doUnmock("@airdesign/taste")
  const solid = (name: "accent2" | "accent3") => [{ kind: "solid" as const, color: { var: name } }]
  const linked: doom.Edit = {
    ...stale,
    writes: [
      ...stale.writes,
      { node: frame, prop: "origin", value: { block: "kpi", props: {} } },
      { node: frame, prop: "hand.block" as never, value: true },
      { node: card, prop: "parent", value: { id: frame, at: doom.orderKeyBetween(null, null) } },
      { node: card, prop: "fills", value: solid("accent2") },
    ],
  }
  const memory = memoryDoomRemote(linked)
  const made = await memory.create({ deck: "replay" })
  if (!made.ok) throw new Error(JSON.stringify(made))
  const sent: string[] = []
  const remote: DoomRemote = {
    ...memory,
    edit: async (body) => {
      sent.push(body.edit.once)
      return memory.edit(body)
    },
  }
  const a = await open(openDoomDeck, remote, "a")
  const b = await open(other, remote, "b")
  const settle = async () => {
    for (let round = 0; round < 20; round += 1) {
      await a.catchUp()
      await a.sync()
      await b.catchUp()
      await b.sync()
    }
  }
  await settle()
  const healed = sent.length
  expect(a.push([{ node: card, prop: "fills", value: solid("accent3") }]).ok).toBe(true)
  await settle()
  expect(sent.slice(healed)).toEqual(["a-2"])
  expect(doom.propOf(b.view().nodes.get(card), "hand")).toEqual({ fills: true })
})
