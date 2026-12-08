import * as doom from "@airdesign/doom"
import { memoryDoomRemote, memoryStorage, type DoomRemote } from "@airdesign/live"
import { act } from "react"
import { afterAll, expect, it, vi } from "vitest"
import type { Opening } from "./deck-session/index"

const fonts = vi.hoisted(() => {
  let arrive = () => undefined as void
  const arrived = new Promise<void>((done) => {
    arrive = done
  })
  return { arrived, arrive: () => arrive() }
})

vi.mock("@airdesign/render", async (original) => ({
  ...(await original<typeof import("@airdesign/render")>()),
  warmDoomFonts: () => fonts.arrived,
}))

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

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

const [deckNode, row] = [doom.nodeId("f:1"), doom.nodeId("f:2")]
const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: { id: deckNode, at: doom.orderKeyBetween(null, null) } },
  ],
}

async function settle() {
  for (let round = 0; round < 8; round += 1) await act(async () => new Promise((done) => setTimeout(done, 0)))
}

it("shows a deck the server calls gone as missing, even when its fonts arrive after that answer", async () => {
  const memory = memoryDoomRemote(start)
  const deck = crypto.randomUUID()
  await memory.create({ deck })
  const remote: DoomRemote = { ...memory, since: async () => ({ ok: false, refusal: "deck" }) }
  const seen: Opening["status"][] = []
  function Probe() {
    seen.push(useDoomDeck(deck, { remote, storage: memoryStorage(), measure: () => null }).status)
    return null
  }
  const root = createRoot(window.document.createElement("div"))
  await act(async () => root.render(<Probe />))
  await settle()
  fonts.arrive()
  await settle()
  expect(seen.at(-1)).toBe("missing")
  await act(async () => root.unmount())
})
