import { act } from "react"
import type { Root } from "react-dom/client"
import { afterAll, beforeAll, expect, it, vi } from "vitest"
import { airaChat } from "@/aira/aira-loop"
import { AiraPanel } from "@/aira/aira-panel"
import { openedAs } from "@/lib/testing/opened-as"

let createRoot: typeof import("react-dom/client").createRoot
let close: () => void

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/s/abc" })
  close = () => window.close()
  window.matchMedia = () =>
    ({ matches: false, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList
  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLTextAreaElement: window.HTMLTextAreaElement,
    Element: window.Element,
    Node: window.Node,
    Event: window.Event,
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
    vi.fn<typeof fetch>(async () => new Response("{}", { status: 500 })),
  )
})

afterAll(() => {
  close()
  vi.unstubAllGlobals()
})

async function mounted(deck: string): Promise<{ readonly root: Root; readonly field: HTMLTextAreaElement }> {
  const host = document.createElement("div")
  document.body.append(host)
  const root = createRoot(host)
  await act(async () => {
    root.render(
      openedAs(
        "deck",
        <AiraPanel
          deck={deck}
          hidden={false}
          undo={async () => "refused"}
          store={{
            list: async () => [],
            put: async () => undefined,
            drop: async () => undefined,
            take: () => [],
            shelve: () => undefined,
          }}
          start={{
            usage: async () => ({
              kind: "usage",
              email: "person@example.com",
              usage: { used: 0, allowed: 2, resets: "2026-12-07T00:00:00.000Z" },
              available: true,
            }),
          }}
        />,
      ),
    )
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
  const field = host.querySelector("textarea")
  if (field === null) throw new Error("no Ask Aira field")
  return { root, field }
}

function type(field: HTMLTextAreaElement, text: string) {
  const setValue = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")?.set
  setValue?.call(field, text)
  field.dispatchEvent(new window.Event("input", { bubbles: true }))
}

it("keeps the words typed to Aira when the layout changes and the panel mounts again", async () => {
  const first = await mounted("deck-typed")
  await act(async () => type(first.field, "Shorten the title"))
  await act(async () => first.root.unmount())
  const again = await mounted("deck-typed")
  expect(again.field.value).toBe("Shorten the title")
  const other = await mounted("deck-other")
  expect(other.field.value).toBe("")
  await act(async () => {
    again.root.unmount()
    other.root.unmount()
  })
})

it("marks a reply undone when its run is undone elsewhere, with no view of its own", async () => {
  const listeners = new Set<() => void>()
  let undone = false
  const host = document.createElement("div")
  document.body.append(host)
  const root = createRoot(host)
  await act(async () => {
    root.render(
      openedAs(
        "deck",
        <AiraPanel
          deck="deck-undone"
          hidden={false}
          undo={async () => "refused"}
          undoneRun={() => undone}
          runSlides={{
            size: () => ({ w: 1920, h: 1080 }),
            numberOf: () => undefined,
            paint: () => null,
            select: () => undefined,
            changed: () => [],
            subscribe: (changed) => {
              listeners.add(changed)
              return () => listeners.delete(changed)
            },
          }}
          start={{
            chat: {
              ...airaChat("deck-undone"),
              exchanges: [{ asked: "Shorten the title", steps: [], end: "done", runs: ["r1"] }],
            },
          }}
        />,
      ),
    )
  })
  expect(host.querySelector("[data-aira-undone]")).toBeNull()
  await act(async () => {
    undone = true
    listeners.forEach((changed) => changed())
  })
  expect(host.querySelector("[data-aira-undone]")).not.toBeNull()
  await act(async () => root.unmount())
})
