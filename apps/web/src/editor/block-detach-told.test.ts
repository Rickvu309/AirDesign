import * as doom from "@airdesign/doom"
import { createDoomDeck, memoryDoomRemote, memoryStorage } from "@airdesign/live"
import { expect, it, vi } from "vitest"

vi.mock("@/components/ui/toast", () => ({ toast: { refusal: () => undefined } }))

const { holdUndo, selectionBlock, toldDeck } = await import("./deck-session/index")

const id = doom.nodeId
const [deckNode, row, slide, chart, plot, bar, other, plain] = [
  "d:1",
  "d:2",
  "d:3",
  "c:1",
  "c:2",
  "c:3",
  "c:4",
  "p:1",
].map(id) as [doom.NodeId, doom.NodeId, doom.NodeId, doom.NodeId, doom.NodeId, doom.NodeId, doom.NodeId, doom.NodeId]
const place = (x: number) => ({ x, y: 0, w: 40, h: 20, rotation: 0, flipH: false, flipV: false })
const solid = (hex: string) => [{ kind: "solid", color: { hex } }]
let key: doom.OrderKey | null = null
const at = (parent: doom.NodeId) => {
  key = doom.orderKeyBetween(key, null)
  return { id: parent, at: key }
}
const layer = (node: doom.NodeId, type: "frame" | "shape", parent: doom.NodeId, x: number): doom.Write[] => [
  { node, prop: "type", value: type },
  { node, prop: "parent", value: at(parent) },
  { node, prop: "box", value: place(x) },
]

const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
    ...layer(chart, "frame", slide, 0),
    { node: chart, prop: "origin", value: { block: "stacked-column", props: { title: "Sales" } } },
    ...layer(plot, "frame", chart, 0),
    ...layer(bar, "shape", plot, 0),
    ...layer(other, "shape", plot, 50),
    ...layer(plain, "shape", slide, 300),
  ],
}

async function opened() {
  const shown: string[] = []
  let hidden = 0
  let undo = () => undefined as unknown
  const made = await createDoomDeck(memoryDoomRemote(start), crypto.randomUUID(), {
    storage: memoryStorage(),
    pause: () => Promise.resolve(),
  })
  if (!made.ok) throw new Error(JSON.stringify(made))
  const client = toldDeck(made.deck, () => undefined, {
    show(name, onUndo) {
      shown.push(name)
      undo = onUndo
    },
    hide() {
      hidden += 1
    },
  })
  return { client, shown, hidden: () => hidden, undo: () => undo() }
}

const linked = (view: doom.Doom) => doom.propOf(view.nodes.get(chart), "origin") !== undefined

it("names the block a selection is inside, and none for a plain layer or a mixed selection", async () => {
  const { client } = await opened()
  const view = client.view()
  expect(selectionBlock(view, [chart])).toBe("Stacked column")
  expect(selectionBlock(view, [bar, other])).toBe("Stacked column")
  expect(selectionBlock(view, [plain])).toBeUndefined()
  expect(selectionBlock(view, [bar, plain])).toBeUndefined()
  const node = view.nodes.get(chart)!
  const saved = new Map(view.nodes).set(chart, {
    ...node,
    origin: { block: "deck/feature-card", v: 2, props: {} },
  } as doom.Node)
  expect(selectionBlock({ ...view, nodes: saved }, [bar])).toBe("Feature card")
})

it("tells a detach once, by the block's name, and its Undo relinks the block", async () => {
  const { client, shown, undo } = await opened()
  client.push([{ node: bar, prop: "fills", value: solid("1F4E79") }])
  expect(shown).toEqual([])
  expect(linked(client.view())).toBe(true)
  client.push([{ node: bar, prop: "opacity", value: 0.5 }])
  expect([shown, linked(client.view())]).toEqual([[], true])
  client.push([{ node: bar, prop: "radius", value: 4 }])
  expect(shown).toEqual(["Stacked column"])
  expect(linked(client.view())).toBe(false)
  undo()
  expect(linked(client.view())).toBe(true)
  expect(doom.propOf(client.view().nodes.get(bar), "radius")).toBeUndefined()
})

it("undoes the detach from its notice while a photo edit still runs, and leaves that edit alone", async () => {
  const { client, undo } = await opened()
  client.push([{ node: bar, prop: "radius", value: 4 }])
  let cancelled = 0
  holdUndo(client, () => {
    cancelled += 1
  })
  undo()
  expect(linked(client.view())).toBe(true)
  expect(cancelled).toBe(0)
  client.undo()
  expect(cancelled).toBe(1)
})

it("closes the notice at the next edit outside the detaching step, so its Undo never undoes a later edit", async () => {
  const { client, shown, hidden } = await opened()
  client.push([{ node: bar, prop: "box", value: place(5) }], { step: "drag" })
  expect(shown).toHaveLength(1)
  client.push([{ node: bar, prop: "box", value: place(9) }], { step: "drag" })
  expect(hidden()).toBe(0)
  client.push([{ node: other, prop: "opacity", value: 0.5 }])
  expect(hidden()).toBe(1)
  expect(shown).toHaveLength(1)
  client.undo()
  expect(hidden()).toBe(1)
})

it("tells nothing when a person detaches a block on purpose, and Undo links it again", async () => {
  const { client, shown } = await opened()
  client.push([{ node: chart, prop: "origin", value: null }])
  expect(linked(client.view())).toBe(false)
  expect(shown).toEqual([])
  client.undo()
  expect(linked(client.view())).toBe(true)
  client.redo()
  expect(linked(client.view())).toBe(false)
})

it("still tells a detach when an edit inside the block names the root's link beside its own writes", async () => {
  const { client, shown } = await opened()
  client.push([
    { node: bar, prop: "parent", value: null },
    { node: chart, prop: "origin", value: null },
  ])
  expect(shown).toEqual(["Stacked column"])
})

it("tells nothing when the whole block moves, is deleted, or a layer outside it changes", async () => {
  const { client, shown } = await opened()
  client.push([{ node: chart, prop: "box", value: place(100) }])
  client.push([{ node: plain, prop: "opacity", value: 0.5 }])
  client.push([{ node: chart, prop: "parent", value: null }])
  expect(shown).toEqual([])
})

it("tells once, by the block's name, when an undo brings a block back after its saved version went", async () => {
  const card = { definition: "deck/card", kind: "block", v: 1, props: {}, root: { type: "frame", name: "Card" } }
  const saved = id("k:1")
  const remote = memoryDoomRemote({
    ...start,
    writes: [
      ...start.writes,
      { node: deckNode, prop: "definitions.deck/card@1" as never, value: card },
      ...layer(saved, "frame", slide, 500),
      { node: saved, prop: "origin", value: { block: "deck/card", v: 1, props: {} } },
    ],
  })
  const made = await createDoomDeck(remote, crypto.randomUUID(), {
    storage: memoryStorage(),
    pause: () => Promise.resolve(),
  })
  if (!made.ok) throw new Error(JSON.stringify(made))
  const unlinked: string[] = []
  const tell = { show: () => undefined, hide: () => undefined, unlinked: (name: string) => void unlinked.push(name) }
  const client = toldDeck(made.deck, () => undefined, tell)
  client.push([{ node: saved, prop: "parent", value: null }])
  expect(await client.sync()).toEqual({ ok: true })
  const author = { kind: "agent", id: "agent", run: "r" } as const
  const writes = [{ node: deckNode, prop: "definitions.deck/card@1" as never, value: null }]
  expect(
    await remote.edit({ deck: client.deck, edit: { once: "remove", author, phase: "start", writes } }),
  ).toMatchObject({
    ok: true,
  })
  await client.catchUp()
  client.undo()
  expect(doom.onDeck(client.view().nodes, saved)).toBe(true)
  expect(doom.propOf(client.view().nodes.get(saved), "origin")).toBeUndefined()
  expect(unlinked).toEqual(["Card"])
})
