import { act } from "react"
import type { Root } from "react-dom/client"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { airaRoutes, mcpRoutes } from "@airdesign/catalog"
import type { SavedChat } from "@/aira/aira-history"
import { useChatHistory } from "@/aira/aira-history-hook"
import { airaChat, type AiraEvent } from "@/aira/aira-loop"
import { AiraPanel } from "@/aira/aira-panel"
import { airaStep } from "@/aira/aira-step"
import { airaCopy } from "@/copy/aira-copy"
import { openedAs } from "@/lib/testing/opened-as"

const usage = { used: 0, allowed: 2, resets: "2026-12-07T00:00:00.000Z" }
const landed = {
  jsonrpc: "2.0",
  id: 1,
  result: { content: [{ type: "text", text: "{}" }], structuredContent: { ok: true } },
}
const later = setTimeout
const line = (value: object) => new TextEncoder().encode(`${JSON.stringify(value)}\n`)

let close: () => void
let createRoot: typeof import("react-dom/client").createRoot
let host: HTMLDivElement
let root: Root
let reply: ReadableStreamDefaultController<Uint8Array> | undefined
let put: SavedChat[]
let shelved: SavedChat[]
let hidden = false

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/s/abc" })
  close = () => window.close()
  window.matchMedia = () =>
    ({ matches: true, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList
  Object.defineProperty(window.document, "visibilityState", { get: () => (hidden ? "hidden" : "visible") })
  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  }))
    vi.stubGlobal(key, value)
  createRoot = (await import("react-dom/client")).createRoot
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
    vi.fn<typeof fetch>(async (input) => {
      if (input === mcpRoutes.mcp.path) return Response.json(landed)
      if (input !== airaRoutes.turn.path) return new Response("{}", { status: 500 })
      return new Response(new ReadableStream<Uint8Array>({ start: (stream) => void (reply = stream) }))
    }),
  )
})

afterAll(() => {
  close()
  vi.unstubAllGlobals()
})

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
  reply = undefined
  put = []
  shelved = []
  hidden = false
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () =>
    root.render(
      openedAs(
        "deck",
        <AiraPanel
          deck="deck-1"
          hidden={false}
          undo={async () => "refused"}
          store={{
            list: async () => [],
            put: async (_deck, chat) => void put.push(chat),
            drop: async () => undefined,
            take: () => [],
            shelve: (_deck, chats) => void shelved.push(...chats),
          }}
          start={{
            request: "Shorten the title",
            usage: async () => ({ kind: "usage", email: "person@example.com", usage, available: true }),
          }}
        />,
      ),
    ),
  )
  await vi.waitFor(() => expect(reply).toBeDefined())
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.useRealTimers()
})

async function send(...lines: readonly object[]) {
  for (const each of lines)
    await act(async () => {
      reply?.enqueue(line(each))
      await new Promise((resolve) => later(resolve, 0))
    })
}

const words = (count: number) =>
  Array.from({ length: count }, (_, at) => ({ type: "text", text: `word${String(at)} ` }))
const lastText = (chat: SavedChat | undefined) => chat?.exchanges.at(-1)?.steps.findLast((step) => step.kind === "text")

it("saves the chat at most once a second while text streams, with every word so far", async () => {
  const asked = put.length
  await send(...words(40))
  expect(host.textContent).toContain("word39")
  expect(put.length - asked).toBe(0)
  await act(async () => vi.advanceTimersByTimeAsync(1000))
  expect(put.length - asked).toBe(1)
  expect(lastText(put.at(-1))).toMatchObject({ text: expect.stringContaining("word39") })
  await act(async () => vi.advanceTimersByTimeAsync(5000))
  expect(put.length - asked).toBe(1)
})

it("saves at once when a tool starts and when the reply ends, and not again for the text before them", async () => {
  const asked = put.length
  await send(...words(3), { type: "tool", id: "t1", name: "airdesign_execute" })
  expect(put.length - asked).toBe(1)
  expect(lastText(put.at(-1))).toMatchObject({ text: "word0 word1 word2 " })
  await send({
    type: "end",
    ok: true,
    stop: "end_turn",
    content: [{ type: "text", text: "word0 word1 word2 " }],
    usage,
  })
  expect(put.at(-1)?.exchanges.at(-1)?.end).toBe("done")
  const ended = put.length
  await act(async () => vi.advanceTimersByTimeAsync(5000))
  expect(put).toHaveLength(ended)
})

it("keeps the last second of text when the page closes", async () => {
  await send(...words(3))
  await act(async () => window.dispatchEvent(new window.Event("pagehide")))
  expect(lastText(shelved.at(-1))).toMatchObject({ text: "word0 word1 word2 " })
})

it("keeps the last second of text when the page is hidden", async () => {
  await send(...words(3))
  hidden = true
  await act(async () => document.dispatchEvent(new window.Event("visibilitychange")))
  expect(lastText(put.at(-1))).toMatchObject({ text: "word0 word1 word2 " })
})

it("keeps the last second of text when the panel goes away", async () => {
  await send(...words(3))
  await act(async () => root.unmount())
  expect(lastText(put.at(-1))).toMatchObject({ text: "word0 word1 word2 " })
})

it.each(["a new chat starts", "another chat is picked"] as const)(
  "keeps the last second of text in its own chat when %s",
  async (leaving) => {
    const saves = new Map<string, SavedChat>()
    let history!: ReturnType<typeof useChatHistory>
    let ids = 0
    const store = {
      list: async () => [],
      put: async (_deck: string, chat: SavedChat) => void saves.set(chat.id, chat),
      drop: async () => undefined,
      take: () => [],
      shelve: () => undefined,
    }
    function Chats() {
      history = useChatHistory({
        deck: "deck-1",
        now: () => 1,
        mint: () => `chat-${String((ids += 1))}`,
        store,
        onRestore: () => undefined,
        empty: () => false,
      })
      return null
    }
    const chats = createRoot(document.createElement("div"))
    await act(async () => chats.render(<Chats />))
    const asked = (text: string) => airaStep(airaChat("deck-1"), { type: "ask", text, target: undefined })
    const typing: AiraEvent = { type: "text", text: "Last words" }
    await act(async () => history.follow(asked("First"), { type: "ask" }))
    if (leaving === "another chat is picked") {
      await act(async () => history.start())
      await act(async () => history.follow(asked("Second"), { type: "ask" }))
    }
    const left = history.openId
    await act(async () => history.follow(airaStep(asked("Asked"), typing), typing))
    await act(async () => (leaving === "a new chat starts" ? history.start() : history.pick("chat-1")))
    await act(async () => vi.advanceTimersByTimeAsync(1000))
    expect(history.openId).not.toBe(left)
    expect([...saves].filter(([, chat]) => lastText(chat) !== undefined).map(([id]) => id)).toEqual([left])
    await act(async () => chats.unmount())
  },
)

it("draws a finished row of steps and a finished text once, however much text follows", async () => {
  const drawn = vi.spyOn(airaCopy, "stepsDone")
  const call = { type: "tool_use", id: "t1", name: "airdesign_execute", input: { deck: "deck-1", script: "get()" } }
  await send(
    { type: "text", text: "First words" },
    { type: "tool", id: "t1", name: "airdesign_execute" },
    { type: "end", ok: true, stop: "tool_use", content: [{ type: "text", text: "First words" }, call], usage },
  )
  await send({ type: "text", text: "Then " })
  expect(host.querySelector("[data-step-count]")).not.toBeNull()
  const before = drawn.mock.calls.length
  await send(...words(20))
  expect(host.textContent).toContain("word19")
  expect(drawn.mock.calls.length - before).toBe(0)
  const inked = [...host.querySelectorAll(".ink-word")].map((word) => word.textContent)
  expect(inked).toContain("word19")
  expect(inked).not.toContain("First")
})

const writing = { type: "tool-start", id: "t1", name: "airdesign_execute" }
const call = {
  type: "tool_use",
  id: "t1",
  name: "airdesign_execute",
  input: { deck: "deck-1", script: "get()", summary: "Add the pricing slide" },
}
const written = { type: "tool", id: call.id, name: call.name, input: call.input }
const lines = () => [...host.querySelectorAll("[data-tool-state]")].map((row) => row.textContent)
const activity = () => host.querySelector("[data-aira-activity]")?.getAttribute("data-aira-activity")
const kinds = (chat: SavedChat | undefined) => chat?.exchanges.at(-1)?.steps.map((step) => step.kind)

describe("while Aira writes a tool call", () => {
  it("shows the step in place of Thinking, then its summary on the same line", async () => {
    expect(activity()).toBe("waiting")
    await send(writing)
    expect(lines()).toEqual([expect.stringContaining("Working on slides")])
    expect(activity()).toBeUndefined()
    const row = host.querySelector("[data-tool-state]")
    await send(written)
    expect(lines()).toEqual([expect.stringContaining("Add the pricing slide")])
    expect(activity()).toBeUndefined()
    expect(host.querySelector("[data-tool-state]")).toBe(row)
  })

  it("keeps the step out of the saved chat until the call is whole", async () => {
    const asked = put.length
    await send(writing)
    expect(put).toHaveLength(asked)
    await act(async () => window.dispatchEvent(new window.Event("pagehide")))
    expect(kinds(shelved.at(-1) ?? put.at(-1))).toEqual([])
    await send(written)
    expect(kinds(put.at(-1))).toEqual(["tool"])
  })

  it("takes the step away when the reply is cut off before the call is whole", async () => {
    await send(writing, { type: "end", ok: true, stop: "max_tokens", content: [], usage })
    expect(lines()).toEqual([])
    expect(activity()).toBe("next")
    expect(kinds(put.at(-1))).toEqual([])
  })

  it("takes the step away when the connection drops, and shows it once when the retry writes it again", async () => {
    const first = reply
    await send(writing)
    await act(async () => {
      first?.error(new TypeError("network"))
      await new Promise((resolve) => later(resolve, 0))
    })
    expect(lines()).toEqual([])
    expect(activity()).toBe("reconnecting")
    await act(async () => vi.advanceTimersByTimeAsync(2000))
    await vi.waitFor(() => expect(reply).not.toBe(first))
    await send({ ...writing, id: "t2" })
    expect(lines()).toEqual([expect.stringContaining("Working on slides")])
  })

  it.each([
    ["the reply fails", { ok: false, refusal: "overloaded" }, []],
    ["the model declines", { ok: true, stop: "refusal", content: [] }, ["text"]],
  ])("takes the step away when %s", async (_, ending, kept) => {
    await send(writing, { type: "end", ...ending, usage })
    expect(lines()).toEqual([])
    expect(kinds(put.at(-1))).toEqual(kept)
  })

  it("takes the step away when the person stops", async () => {
    await send({ type: "text", text: "On it." }, writing)
    expect(lines()).toHaveLength(1)
    await act(async () => {
      host.querySelector<HTMLElement>('button[aria-label="Stop"]')?.click()
      reply?.error(new DOMException("stopped", "AbortError"))
      await new Promise((resolve) => later(resolve, 0))
    })
    expect(lines()).toEqual([])
    expect(activity()).toBe("stopped")
    expect(kinds(put.at(-1))).toEqual(["text"])
  })

  it("shows one line for several calls in one answer, and none for a plan", async () => {
    await send({ type: "tool-start", id: "p1", name: "airdesign_plan" })
    expect(lines()).toEqual([])
    expect(activity()).toBe("waiting")
    await send(writing, written, { ...writing, id: "t2" })
    expect(lines()).toEqual([expect.stringContaining("Add the pricing slide")])
  })

  it("reads an older server, which names a call only once it is whole", async () => {
    await send({ type: "tool", id: call.id, name: call.name, input: { deck: "deck-1", script: "get()" } })
    expect(lines()).toEqual([expect.stringContaining("Working on slides")])
    expect(activity()).toBe("waiting")
  })
})
