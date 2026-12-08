import { deckFormat } from "@airdesign/catalog"
import { act } from "react"
import { afterAll, afterEach, expect, it, vi } from "vitest"

const module = "jsdom"
const { JSDOM } = await import(module)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://localhost/",
}).window
for (const [name, value] of Object.entries({
  window,
  document: window.document,
  navigator: window.navigator,
  HTMLElement: window.HTMLElement,
  HTMLInputElement: window.HTMLInputElement,
  HTMLTextAreaElement: window.HTMLTextAreaElement,
  Element: window.Element,
  Node: window.Node,
  Event: window.Event,
  IS_REACT_ACT_ENVIRONMENT: true,
}))
  vi.stubGlobal(name, value)

const { createRoot } = await import("react-dom/client")
const { reloadOnce, useNewerReload } = await import("./newer-build")

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

function pageOf() {
  const kept = new Map<string, string>()
  const page = {
    reloads: 0,
    store: () => ({
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    }),
    reload: () => {
      page.reloads += 1
    },
  }
  return page
}

function deckOf() {
  const listeners = new Set<() => void>()
  let saved: (kept: boolean) => void = () => undefined
  const deck = {
    isNewer: false,
    asked: 0,
    newer: () => deck.isNewer,
    saved: () => {
      deck.asked += 1
      return new Promise<boolean>((done) => {
        saved = done
      })
    },
    finish: (kept: boolean) => saved(kept),
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    turn() {
      deck.isNewer = true
      for (const listener of listeners) listener()
    },
  }
  return deck
}

const host = document.createElement("div")
document.body.append(host)
const root = createRoot(host)
let stuck = false

function Probe(props: { deck: ReturnType<typeof deckOf>; busy: boolean; page: ReturnType<typeof pageOf> }) {
  stuck = useNewerReload(props.deck, props.busy, props.page)
  return null
}

afterEach(async () => {
  await act(async () => root.render(null))
  stuck = false
})

it("reloads a tab once per code version, so a tab that comes back on the same code never reloads again", () => {
  const page = pageOf()
  expect(reloadOnce(page)).toBe(true)
  expect(reloadOnce(page)).toBe(false)
  expect(page.reloads).toBe(1)
})

it("never reloads when the tab cannot remember that it already did", () => {
  const page = {
    ...pageOf(),
    store: () => {
      throw new Error("blocked")
    },
  }
  expect(reloadOnce(page)).toBe(false)
})

it("waits for the person's work to finish, then for the device to hold every edit, before it reloads", async () => {
  const page = pageOf()
  const deck = deckOf()
  await act(async () => root.render(<Probe deck={deck} busy={false} page={page} />))
  expect(deck.asked).toBe(0)
  await act(async () => root.render(<Probe deck={deck} busy page={page} />))
  await act(async () => deck.turn())
  expect(deck.asked).toBe(0)
  await act(async () => root.render(<Probe deck={deck} busy={false} page={page} />))
  expect(deck.asked).toBe(1)
  expect(page.reloads).toBe(0)
  await act(async () => deck.finish(true))
  expect(page.reloads).toBe(1)
  expect(stuck).toBe(false)
})

it("waits while a pointer is held or a field has focus", async () => {
  const page = pageOf()
  const deck = deckOf()
  const field = document.createElement("input")
  document.body.append(field)
  await act(async () => root.render(<Probe deck={deck} busy={false} page={page} />))
  await act(async () => field.focus())
  await act(async () => deck.turn())
  expect(deck.asked).toBe(0)
  await act(async () => field.blur())
  await act(async () => window.dispatchEvent(new Event("pointerdown")))
  expect(deck.asked).toBe(1)
  await act(async () => deck.finish(true))
  expect(page.reloads).toBe(0)
  await act(async () => window.dispatchEvent(new Event("pointerup")))
  expect(deck.asked).toBe(2)
  await act(async () => deck.finish(true))
  expect(page.reloads).toBe(1)
  field.remove()
})

it("says so once and stays when the reload brought back the same code", async () => {
  const page = pageOf()
  page.store().setItem("airdesign.reloaded-for", String(deckFormat))
  const deck = deckOf()
  await act(async () => root.render(<Probe deck={deck} busy={false} page={page} />))
  await act(async () => deck.turn())
  await act(async () => deck.finish(true))
  expect(page.reloads).toBe(0)
  expect(stuck).toBe(true)
})

it("stays without a reload when the device could not keep the edits", async () => {
  const page = pageOf()
  const deck = deckOf()
  await act(async () => root.render(<Probe deck={deck} busy={false} page={page} />))
  await act(async () => deck.turn())
  await act(async () => deck.finish(false))
  expect(page.reloads).toBe(0)
  expect(stuck).toBe(false)
})
