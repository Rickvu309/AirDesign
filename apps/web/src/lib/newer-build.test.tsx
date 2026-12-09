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
const { reloadOnce, useNewerReload, watchChunks } = await import("./newer-build")

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

function pageOf() {
  const kept = new Map<string, string>()
  const page = {
    reloads: 0,
    served: "/assets/index-a.js",
    build: () => page.served,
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

function builtOf() {
  const listeners = new Set<() => void>()
  const built = {
    isStale: false,
    stale: () => built.isStale,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    mark() {
      built.isStale = true
      for (const listener of listeners) listener()
    },
  }
  return built
}

let fresh = builtOf()

function Probe(props: {
  deck: ReturnType<typeof deckOf>
  busy: boolean
  page: ReturnType<typeof pageOf>
  built?: ReturnType<typeof builtOf>
}) {
  stuck = useNewerReload(props.deck, props.busy, props.page, props.built ?? fresh)
  return null
}

function online(on: boolean) {
  Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => on })
  window.dispatchEvent(new Event(on ? "online" : "offline"))
}

afterEach(async () => {
  await act(async () => root.render(null))
  stuck = false
  fresh = builtOf()
  online(true)
  vi.useRealTimers()
})

it("reloads a tab once per build, so a reload that lands on the same build never reloads again", () => {
  const page = pageOf()
  expect(reloadOnce(page)).toBe(true)
  expect(reloadOnce(page)).toBe(false)
  expect(page.reloads).toBe(1)
  page.served = "/assets/index-b.js"
  expect(reloadOnce(page)).toBe(true)
  expect(reloadOnce(page)).toBe(false)
  expect(page.reloads).toBe(2)
})

it("stops after one reload per build when a deploy serves two builds by turns", () => {
  const page = pageOf()
  for (let turn = 0; turn < 6; turn += 1) {
    page.served = turn % 2 === 0 ? "/assets/index-a.js" : "/assets/index-b.js"
    reloadOnce(page)
  }
  expect(page.reloads).toBe(2)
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
  reloadOnce(page)
  const deck = deckOf()
  await act(async () => root.render(<Probe deck={deck} busy={false} page={page} />))
  await act(async () => deck.turn())
  await act(async () => deck.finish(true))
  expect(page.reloads).toBe(1)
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

it("reloads a tab whose served build is newer once its hands are free and the device holds every edit", async () => {
  const page = pageOf()
  const deck = deckOf()
  await act(async () => root.render(<Probe deck={deck} busy page={page} />))
  await act(async () => fresh.mark())
  expect(deck.asked).toBe(0)
  await act(async () => root.render(<Probe deck={deck} busy={false} page={page} />))
  expect(deck.asked).toBe(1)
  await act(async () => deck.finish(true))
  expect(page.reloads).toBe(1)
  expect(stuck).toBe(false)
})

it("never reloads while the device is offline, and reloads once it is back", async () => {
  const page = pageOf()
  const deck = deckOf()
  await act(async () => online(false))
  await act(async () => root.render(<Probe deck={deck} busy={false} page={page} />))
  await act(async () => fresh.mark())
  expect(deck.asked).toBe(0)
  await act(async () => online(true))
  expect(deck.asked).toBe(1)
  await act(async () => deck.finish(true))
  expect(page.reloads).toBe(1)
})

it("says so when no safe moment comes within ten minutes, and still reloads at the next one", async () => {
  vi.useFakeTimers()
  const page = pageOf()
  const deck = deckOf()
  await act(async () => root.render(<Probe deck={deck} busy page={page} />))
  await act(async () => fresh.mark())
  await act(async () => vi.advanceTimersByTime(10 * 60_000 - 1))
  expect(stuck).toBe(false)
  await act(async () => vi.advanceTimersByTime(1))
  expect(stuck).toBe(true)
  expect(deck.asked).toBe(0)
  await act(async () => root.render(<Probe deck={deck} busy={false} page={page} />))
  await act(async () => deck.finish(true))
  expect(page.reloads).toBe(1)
})

function chunkWindow(served: string, answer: () => Promise<Response>) {
  const target = new window.EventTarget()
  const doc = new JSDOM(`<!doctype html><script type="module" src="${served}"></script>`).window.document as Document
  const asked: string[] = []
  const win = Object.assign(target, {
    document: doc,
    navigator: { onLine: true },
    location: { href: "https://studio.airdesign.app/d/deck-1" },
    fetch: async (path: string) => {
      asked.push(path)
      return answer()
    },
  })
  return { win, asked, fail: () => target.dispatchEvent(new Event("vite:preloadError")) }
}

const html = (served: string) =>
  new Response(`<!doctype html><script type="module" src="${served}"></script>`, {
    headers: { "content-type": "text/html" },
  })

it("calls the tab stale when a chunk fails and the page now names another build", async () => {
  const built = builtOf()
  const tab = chunkWindow("/assets/index-a.js", async () => html("/assets/index-b.js"))
  watchChunks(tab.win, built)
  tab.fail()
  tab.fail()
  await vi.waitFor(() => expect(built.isStale).toBe(true))
  expect(tab.asked).toEqual(["https://studio.airdesign.app/d/deck-1"])
})

it("keeps the tab when a chunk fails but the page still names this build, the page is not HTML, or the device is offline", async () => {
  for (const answer of [
    async () => html("/assets/index-a.js"),
    async () => new Response("down", { status: 503 }),
    async () => new Response("<p>/assets/index-b.js</p>", { headers: { "content-type": "text/plain" } }),
    async () => {
      throw new TypeError("offline")
    },
  ]) {
    const built = builtOf()
    const tab = chunkWindow("/assets/index-a.js", answer)
    watchChunks(tab.win, built)
    tab.fail()
    await vi.waitFor(() => expect(tab.asked).toHaveLength(1))
    await new Promise((done) => setTimeout(done, 0))
    expect(built.isStale).toBe(false)
  }
  const built = builtOf()
  const tab = chunkWindow("/assets/index-a.js", async () => html("/assets/index-b.js"))
  tab.win.navigator.onLine = false
  watchChunks(tab.win, built)
  tab.fail()
  expect(tab.asked).toEqual([])
})
