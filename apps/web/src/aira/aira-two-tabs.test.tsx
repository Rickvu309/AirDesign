import { act } from "react"
import type { Root } from "react-dom/client"
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest"
import { airaRoutes } from "@airdesign/catalog"
import type { SavedChat } from "@/aira/aira-history"
import { AiraPanel } from "@/aira/aira-panel"
import { openedAs } from "@/lib/testing/opened-as"
import { ended } from "./testing/aira-loop-script"
import { browserTabs, Line, locks } from "./testing/browser-tabs"

type Reply = ReadableStreamDefaultController<Uint8Array>

let close: () => void
let createRoot: typeof import("react-dom/client").createRoot
let replies: Reply[] = []
let kept = new Map<string, SavedChat>()
let roots: Root[] = []

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/s/abc" })
  close = () => window.close()
  window.matchMedia = () =>
    ({ matches: true, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList
  const { document, HTMLElement, Element, Node } = window
  const globals = { window, document, HTMLElement, Element, Node, IS_REACT_ACT_ENVIRONMENT: true }
  for (const [key, value] of Object.entries(globals)) vi.stubGlobal(key, value)
  createRoot = (await import("react-dom/client")).createRoot
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  vi.stubGlobal("BroadcastChannel", Line)
  vi.stubGlobal("navigator", { locks, onLine: true, userAgent: "", platform: "" })
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>(async (input, init) => {
      if (input !== airaRoutes.turn.path) return new Response("{}", { status: 500 })
      const start = (reply: Reply) => {
        replies.push(reply)
        init?.signal?.addEventListener("abort", () => reply.error(new DOMException("stopped", "AbortError")))
      }
      return new Response(new ReadableStream<Uint8Array>({ start }))
    }),
  )
})

beforeEach(() => {
  vi.useFakeTimers()
  replies = []
  kept = new Map()
  roots = []
})

afterEach(async () => {
  for (const root of roots) await act(async () => root.unmount())
  browserTabs.clear()
  vi.useRealTimers()
})

afterAll(() => {
  close()
  vi.unstubAllGlobals()
})

const pass = (ms = 20) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))

async function tab() {
  const host = document.createElement("div")
  document.body.append(host)
  const root = createRoot(host)
  roots.push(root)
  const usage = { used: 0.5, allowed: 2, resets: "2026-12-07T00:00:00.000Z" }
  await act(async () =>
    root.render(
      openedAs(
        "deck",
        <AiraPanel
          deck="deck-1"
          hidden={false}
          undo={async () => ({ ok: false, reason: "nothing" }) as never}
          store={{
            list: async () => [...kept.values()],
            put: async (_deck, chat) => void kept.set(chat.id, chat),
            drop: async () => undefined,
            take: () => [],
            shelve: () => undefined,
          }}
          start={{ usage: async () => ({ kind: "usage", email: "ada@example.com", usage, available: true }) }}
        />,
      ),
    ),
  )
  await pass()
  const button = (label: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
  return {
    text: () => host.textContent ?? "",
    button,
    press: async (label: string) => {
      await act(async () => button(label)!.click())
      await pass()
    },
    meter: () => button("Weekly usage")!.querySelector("circle:last-child")!.getAttribute("stroke-dasharray"),
    say: async (text: string) => {
      const field = host.querySelector("textarea")!
      const write = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")!.set!
      await act(async () => {
        write.call(field, text)
        field.dispatchEvent(new window.Event("input", { bubbles: true }))
      })
      await act(async () => field.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
      await pass()
    },
    shut: async () => {
      roots = roots.filter((each) => each !== root)
      await act(async () => root.unmount())
      await pass()
    },
  }
}

async function send(at: number, ...lines: readonly object[]) {
  await act(async () => {
    for (const line of lines) replies[at]!.enqueue(new TextEncoder().encode(`${JSON.stringify(line)}\n`))
  })
  await pass(1_500)
}

const says = (text: string) => ({ type: "text", text })
const over = (text: string) => ({ ...ended([{ type: "text", text }]) })

it("shows the work in a second tab, and stops it from there", async () => {
  const [one, two] = [await tab(), await tab()]
  await one.say("Alpha")
  await send(0, says("The idea"))
  expect(two.text()).toContain("The idea")
  await two.press("Stop")
  await pass(1_500)
  for (const each of [one, two]) {
    expect(each.button("Stop")).toBeNull()
    expect(each.text()).toContain("Request stopped")
  }
})

it("sends what waits in two tabs once each, one after another", async () => {
  const [one, two] = [await tab(), await tab()]
  await one.say("Alpha")
  await send(0, says("First"))
  await one.say("Bravo")
  await two.say("Charlie")
  for (const at of [0, 1, 2]) {
    expect(replies).toHaveLength(at + 1)
    await send(at, over(`Reply ${String(at)}`))
  }
  expect(replies).toHaveLength(3)
  expect(one.text()).toContain("Charlie")
  expect(two.text()).toContain("Bravo")
})

it("leaves a second tab free to start another chat, and says when the tab at work is gone", async () => {
  const [one, two] = [await tab(), await tab()]
  await one.say("Alpha")
  await send(0, says("The idea"))
  expect(one.button("New chat")?.disabled).toBe(true)
  expect(two.button("New chat")?.disabled).toBe(false)
  await one.shut()
  await pass(2_000)
  expect(two.button("Stop")).toBeNull()
  expect(two.text()).toContain("Request stopped")
})

it("keeps the reading of the usage after a turn in another tab", async () => {
  const [one, two] = [await tab(), await tab()]
  await one.say("Alpha")
  const usage = { used: 1.8, allowed: 2, resets: "2026-12-07T00:00:00.000Z" }
  await send(0, { ...over("First"), usage })
  const reading = one.meter()
  await two.say("Bravo")
  await send(1, says("Second"))
  expect(one.text()).toContain("Second")
  expect(one.meter()).toBe(reading)
})
