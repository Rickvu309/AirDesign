import { productDefaults } from "@airdesign/catalog"
import { productFormats } from "@airdesign/taste"
import { act } from "react"
import type { Root } from "react-dom/client"
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest"

const page = await vi.hoisted(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM('<!doctype html><html dir="ltr"><body></body></html>', { url: "http://localhost/" })
  window.matchMedia = () =>
    ({ matches: false, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList
  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    navigator: window.navigator,
    localStorage: window.localStorage,
    sessionStorage: window.sessionStorage,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    ShadowRoot: window.ShadowRoot,
    MutationObserver: window.MutationObserver,
    getComputedStyle: window.getComputedStyle.bind(window),
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    requestAnimationFrame: (run: FrameRequestCallback) => setTimeout(() => run(0), 0),
    cancelAnimationFrame: (id: number) => clearTimeout(id),
    requestIdleCallback: (run: () => void) => setTimeout(run, 0),
    cancelIdleCallback: (id: number) => clearTimeout(id),
    IS_REACT_ACT_ENVIRONMENT: true,
  }))
    vi.stubGlobal(key, value)
  return window
})

const { deckRoutes, doomRoutes } = await import("@airdesign/catalog")
const { createRoot } = await import("react-dom/client")
const { StrictMode } = await import("react")
const { default: App } = await import("@/App")
await import("@/editor/editor")
const { homeCopy, pageSizeWords, productWords } = await import("@/copy/home-copy")
const { handFirstRequest, peekFirstRequest } = await import("@/lib/first-request")

let host: HTMLElement
let root: Root
let asked: Record<string, unknown>[] = []

beforeEach(() => {
  asked = []
  Object.defineProperty(page, "innerWidth", { value: 1280, configurable: true })
  vi.stubGlobal("fetch", async (url: string, init?: { body?: string }) => {
    const path = new URL(String(url), "http://localhost").pathname
    if (path.endsWith(deckRoutes.list.path))
      return Response.json({ ok: true, account: { email: "person@example.com" }, decks: [], trash: [] })
    if (path.endsWith(doomRoutes.create.path)) asked.push(JSON.parse(init?.body ?? "{}"))
    return Response.json({ ok: false, refusal: "limit" })
  })
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

afterAll(() => {
  page.close()
  vi.unstubAllGlobals()
})

async function openAt(address: string, strict = false) {
  page.history.replaceState(null, "", address)
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () =>
    root.render(
      strict ? (
        <StrictMode>
          <App />
        </StrictMode>
      ) : (
        <App />
      ),
    ),
  )
}

const button = (name: string) =>
  [...document.querySelectorAll<HTMLElement>("button")].find(
    (each) => (each.getAttribute("aria-label") ?? each.textContent?.trim()) === name,
  )
const items = () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
const press = (target: HTMLElement | undefined) => act(async () => target?.click())
const settled = (check: () => void) => act(() => vi.waitFor(check))
const wanted = () => asked.map(({ deck, ...rest }) => ({ ...rest, named: typeof deck }))

it("makes a deck from the first choice of New, asking for nothing but a deck", async () => {
  await openAt("/")
  await press(button(homeCopy.newFile))
  await press(items()[0])
  expect(page.location.pathname + page.location.search).toBe("/s")
  await settled(() => expect(wanted()).toEqual([{ named: "string" }]))
})

it("makes a plain deck after a request to Aira was refused, and drops the held request", async () => {
  handFirstRequest("A poster for our launch")
  await openAt("/")
  await press(button(homeCopy.newFile))
  await press(items()[0])
  await settled(() => expect(wanted()).toEqual([{ named: "string" }]))
  expect(peekFirstRequest()).toBeUndefined()
})

it("offers a deck and every page size under one button, and makes a Portrait page in two presses", async () => {
  await openAt("/")
  await press(button(homeCopy.newFile))
  expect(items().map((item) => item.textContent)).toEqual([
    productWords.deck.mark,
    ...productDefaults.page.formats.map((format) => pageSizeWords[format].name + pageSizeWords[format].size),
  ])
  await press(items()[1])
  expect(page.location.pathname + page.location.search).toBe("/s?product=page&format=portrait")
  await settled(() => expect(wanted()).toEqual([{ named: "string", product: "page", format: "portrait" }]))
})

it("asks for the same page again after a reload, and on both of React's strict passes", async () => {
  await openAt("/s?product=page&format=story", true)
  await settled(() => expect(asked.length).toBeGreaterThan(1))
  for (const body of wanted()) expect(body).toEqual({ named: "string", product: "page", format: "story" })
})

it("closes the choices on Escape and gives the button its focus back", async () => {
  await openAt("/")
  const trigger = button(homeCopy.newFile)
  trigger?.focus()
  await press(trigger)
  await act(async () => {
    items()[0]?.dispatchEvent(new page.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }))
  })
  await settled(() => expect(items()).toEqual([]))
  await settled(() => expect(document.activeElement).toBe(trigger))
})

it("tells a person the size each page really has", () => {
  for (const { name, size, paper } of productFormats.page) {
    const words = pageSizeWords[name as keyof typeof pageSizeWords]
    const { w, h } = paper ?? size
    expect(words.size).toBe(`${String(w)} × ${String(h)} ${paper === undefined ? "px" : "mm"}`)
  }
})
