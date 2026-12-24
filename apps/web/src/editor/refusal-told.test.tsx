import * as doom from "@airdesign/doom"
import { memoryDoomRemote, memoryStorage, type DoomRemote } from "@airdesign/live"
import { act } from "react"
import { afterAll, expect, it, vi } from "vitest"
import { geometryOf } from "@/editing/slide-geometry"

const told = vi.hoisted(() => [] as string[])
vi.mock("@/components/ui/toast", () => ({ toast: { refusal: (text: string) => told.push(text) } }))

const module = "jsdom"
const { JSDOM } = await import(module)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://localhost/",
}).window
for (const [name, value] of Object.entries({
  window,
  document: window.document,
  navigator: window.navigator,
  localStorage: window.localStorage,
  sessionStorage: window.sessionStorage,
  HTMLElement: window.HTMLElement,
  Element: window.Element,
  Node: window.Node,
  IS_REACT_ACT_ENVIRONMENT: true,
}))
  vi.stubGlobal(name, value)

const { createRoot } = await import("react-dom/client")
const { useDoomDeck } = await import("./deck-session/index")
const { arranged } = await import("./canvas-gestures/index")
const { refusalFileCopy } = await import("@/copy/editor-copy")

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

const id = doom.nodeId
const [deckNode, row, slide, holder] = [id("r:1"), id("r:2"), id("r:3"), id("r:4")] as const
const place = (x: number) => ({ x, y: 0, w: 40, h: 20, rotation: 0, flipH: false, flipV: false })
let key: doom.OrderKey | null = null
const at = (parent: doom.NodeId) => {
  key = doom.orderKeyBetween(key, null)
  return { id: parent, at: key }
}
const layers = 2_600

const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
    { node: holder, prop: "type", value: "frame" },
    { node: holder, prop: "parent", value: at(slide) },
    { node: holder, prop: "box", value: place(0) },
    ...Array.from({ length: layers }, (_, layer): doom.Write[] => [
      { node: id(`r:${layer + 10}`), prop: "type", value: "shape" },
      { node: id(`r:${layer + 10}`), prop: "parent", value: at(holder) },
      { node: id(`r:${layer + 10}`), prop: "box", value: place(layer % 100) },
    ]).flat(),
  ],
}

async function opened(remote: DoomRemote, deck: string) {
  let ready: Extract<ReturnType<typeof useDoomDeck>, { status: "ready" }> | null = null
  function Probe() {
    const opening = useDoomDeck(deck, { remote, storage: memoryStorage() })
    if (opening.status === "ready") ready = opening
    return null
  }
  const host = window.document.createElement("div")
  const root = createRoot(host)
  await act(async () => root.render(<Probe />))
  for (let round = 0; round < 50 && ready === null; round += 1)
    await act(async () => new Promise((done) => setTimeout(done, 5)))
  if (ready === null) throw new Error("the deck never opened")
  return { client: (ready as { deck: import("@airdesign/live").DoomDeck }).deck, close: () => root.unmount() }
}

it("tells the person when a paste would take the deck past its layer limit", async () => {
  const remote = memoryDoomRemote(start)
  const deck = crypto.randomUUID()
  await remote.create({ deck })
  const { client, close } = await opened(remote, deck)
  const view = client.view()
  const context = {
    client,
    view,
    geometry: geometryOf([]),
    measure: null,
    selection: { ids: [holder], inside: null },
    slide,
    onSelection: () => undefined,
  }
  told.length = 0
  arranged("copy", context)
  arranged("paste", context)
  expect(doom.countsOf(client.view()).elements).toBe(doom.countsOf(view).elements)
  expect(told).toEqual([refusalFileCopy.deck.layerLimit(doom.limits.elements)])
  expect(client.push([{ node: holder, prop: "box", value: place(30) }]).ok).toBe(true)
  expect(told).toEqual([refusalFileCopy.deck.layerLimit(doom.limits.elements)])
  await act(async () => close())
})
