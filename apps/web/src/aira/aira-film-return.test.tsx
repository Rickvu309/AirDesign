import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest"
import { airaRoutes, mcpRoutes } from "@airdesign/catalog"
import type { Product } from "@airdesign/doom"
import { readSavedChat, savedChat } from "@/aira/aira-history"
import { airaChat, type AiraExchange } from "@/aira/aira-loop"
import { AiraPanel } from "@/aira/aira-panel"
import { airaCopy } from "@/copy/aira-copy"
import { openedAs } from "@/lib/testing/opened-as"
import { call, edit, edited, ended, stop } from "./testing/aira-loop-script"

const deck = "deck-1"
const lost: AiraExchange = {
  asked: "Make the launch video",
  end: "connection-lost",
  steps: [{ kind: "text", text: "The idea" }],
  runs: ["run-1"],
}

let host: HTMLDivElement
let root: Root
let close: () => void
let online = true
let turns = 0
let saved: unknown
let editing = false
let closing: (() => void) | undefined

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/s/abc" })
  close = () => window.close()
  window.matchMedia = () =>
    ({ matches: true, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList
  Object.defineProperty(window.navigator, "onLine", { get: () => online })
  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    navigator: window.navigator,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  }))
    vi.stubGlobal(key, value)
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>(async (input, init) => {
      if (String(input) === mcpRoutes.mcp.path && editing) {
        const { id, params } = JSON.parse(String(init?.body))
        if (params.name === stop) await new Promise<void>((done) => (closing = done))
        const result = { content: [{ type: "text", text: "{}" }], ...edited }
        return new Response(`data: ${JSON.stringify({ jsonrpc: "2.0", id, result })}\n\n`)
      }
      if (input !== airaRoutes.turn.path) return new Response("{}", { status: 500 })
      if (!online) throw new TypeError("network")
      turns += 1
      if (editing && turns === 1) {
        online = false
        window.dispatchEvent(new window.Event("offline"))
        return new Response(`${JSON.stringify(ended([call("c1", edit, { deck, script: "x" })]))}\n`)
      }
      return new Response(
        new ReadableStream({
          start: (stream) =>
            init?.signal?.addEventListener("abort", () => stream.error(new DOMException("stopped", "AbortError"))),
        }),
      )
    }),
  )
})

beforeEach(() => {
  online = true
  turns = 0
  saved = undefined
  editing = false
  closing = undefined
  vi.useFakeTimers()
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.useRealTimers()
})

afterAll(() => {
  close()
  vi.unstubAllGlobals()
})

const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))

async function connection(to: boolean) {
  online = to
  await act(async () => void window.dispatchEvent(new window.Event(to ? "online" : "offline")))
  await pass(50)
}

async function open(product: Product, start: { readonly request?: string }, chats: readonly AiraExchange[] = []) {
  const usage = { used: 0, allowed: 2, resets: "2026-12-07T00:00:00.000Z" }
  const list = chats.map((exchange, index) =>
    savedChat({ ...airaChat(deck), exchanges: [exchange] }, { id: `chat-${String(index)}`, started: 1, updated: 2 }),
  )
  await act(async () =>
    root.render(
      openedAs(
        product,
        <AiraPanel
          deck={deck}
          hidden={false}
          undo={async () => ({ ok: false, reason: "nothing" }) as never}
          store={{
            list: async () => list.flatMap((chat) => chat ?? []),
            put: async (_deck, chat) => {
              saved = chat
            },
            drop: async () => undefined,
            take: () => [],
            shelve: () => undefined,
          }}
          start={{ usage: async () => ({ kind: "usage", email: "ada@example.com", usage, available: true }), ...start }}
        />,
      ),
    ),
  )
  await pass(50)
}

it("goes on with a film once when the connection it lost here is back", async () => {
  online = false
  await open("motion", { request: "Make the launch video" })
  await pass(30_000)
  expect(host.textContent).toContain(airaCopy.videoSafe)
  expect(turns).toBe(0)
  await connection(true)
  expect(turns).toBe(1)
  await connection(false)
  await connection(true)
  expect(turns).toBe(1)
})

it("goes on when the connection is back before the lost reply was closed", async () => {
  editing = true
  await open("motion", { request: "Make the launch video" })
  await pass(30_000)
  expect(host.textContent).toContain(airaCopy.videoSafe)
  await connection(true)
  expect(turns).toBe(1)
  await act(async () => closing?.())
  await pass(50)
  expect(turns).toBe(2)
})

it("waits for a press in a chat opened again after its connection was lost", async () => {
  await open("motion", {}, [lost])
  expect(host.textContent).toContain(airaCopy.videoPaused.title)
  await connection(false)
  await connection(true)
  expect(turns).toBe(0)
})

it.each([
  ["motion", true],
  ["deck", undefined],
] as const)("keeps a %s whose panel closed while Aira worked", async (product, pageClosed) => {
  await open(product, { request: "Make it" })
  expect(turns).toBe(1)
  await act(async () => root.unmount())
  await pass(50)
  const last = readSavedChat(saved, deck)?.exchanges.at(-1)
  expect([last?.end, last?.pageClosed]).toEqual(["stopped", pageClosed])
  root = createRoot(host)
})
