import { doomFromTree } from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { type DoomRemote, memoryDoomRemote, memoryStorage, openDoomDeck } from "@airdesign/live"
import { act } from "react"
import { afterAll, afterEach, expect, it, vi } from "vitest"

const page = await vi.hoisted(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM('<!doctype html><html dir="ltr"><body></body></html>', { url: "http://localhost/" })
  window.matchMedia = () =>
    ({ matches: true, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList
  Object.defineProperty(window.HTMLElement.prototype, "animate", {
    value: () => ({ finished: Promise.resolve(), cancel: () => undefined }),
  })
  for (const [key, value] of Object.entries({
    window,
    location: window.location,
    document: window.document,
    navigator: window.navigator,
    sessionStorage: window.sessionStorage,
    HTMLElement: window.HTMLElement,
    HTMLInputElement: window.HTMLInputElement,
    HTMLTextAreaElement: window.HTMLTextAreaElement,
    Element: window.Element,
    Node: window.Node,
    getComputedStyle: window.getComputedStyle.bind(window),
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    requestAnimationFrame: (run: FrameRequestCallback) => setTimeout(() => run(0), 0),
    cancelAnimationFrame: (id: number) => clearTimeout(id),
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: async () => Response.json({ ok: false }, { status: 500 }),
  }))
    vi.stubGlobal(key, value)
  vi.stubEnv("VITE_AIR_MOTION", "on")
  return window
})

const { createRoot } = await import("react-dom/client")
const { default: MobileDeckView } = await import("./mobile-deck-view")
const { filmCopy } = await import("@/copy/film-copy")
const { homeCopy } = await import("@/copy/home-copy")
const { productCopy } = await import("@/copy/product-copy")
const { forgetOpeningDeck, openingDecks } = await import("@/lib/first-request")
const { newFilePath } = await import("@/lib/new-file")

const host = document.createElement("div")
document.body.append(host)
let root = createRoot(host)

afterEach(async () => {
  await act(async () => root.unmount())
  root = createRoot(host)
  for (const deck of openingDecks()) forgetOpeningDeck(deck)
})
afterAll(() => {
  page.close()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const blank = doomFromTree({ theme: testTheme, name: "Blank", slides: [{ children: [] }] }).edit
const node = blank.writes.find((write) => "prop" in write && write.prop === "name")!.node
const film = { ...blank, writes: [...blank.writes, { node, prop: "product", value: "motion" }] } as typeof blank

async function start(remote: DoomRemote) {
  page.history.replaceState(null, "", newFilePath({ product: "motion" }))
  await act(async () => root.render(<MobileDeckView id={null} remote={remote} onSignIn={() => undefined} />))
}

const says = (title: string) =>
  vi.waitFor(
    async () => {
      await act(async () => new Promise((resolve) => setTimeout(resolve, 20)))
      expect(host.querySelector("[data-aira-panel] h1, main h1")?.textContent).toBe(title)
    },
    { timeout: 4_000 },
  )

it("makes a video at once, gives it its own address and asks what is being launched", async () => {
  const remote = memoryDoomRemote(film)
  const create = vi.spyOn(remote, "create")
  await start(remote)
  await says(filmCopy.start.opening.title)
  expect(create).toHaveBeenCalledOnce()
  const [made] = create.mock.calls[0]!
  expect(made).toMatchObject({ product: "motion" })
  expect(page.location.pathname).toBe(`/s/${made.deck}`)
  expect(page.location.search).toBe("")
  expect(openingDecks()).toEqual([made.deck])
})

it("keeps a video that was left blank and opened again, once it is edited", async () => {
  const remote = memoryDoomRemote(film)
  const create = vi.spyOn(remote, "create")
  await start(remote)
  await says(filmCopy.start.opening.title)
  const { deck } = create.mock.calls[0]![0]
  await act(async () => root.unmount())
  root = createRoot(host)
  await act(async () => root.render(<MobileDeckView id={deck} remote={remote} onSignIn={() => undefined} />))
  await says(filmCopy.start.opening.title)
  expect(openingDecks()).toEqual([deck])
  const other = await openDoomDeck(remote, deck, { storage: memoryStorage() })
  if (!other.ok) throw new Error(other.refusal)
  other.deck.push([{ node, prop: "name", value: "My launch" }])
  await other.deck.saved()
  await vi.waitFor(() => expect(openingDecks()).toEqual([]), { timeout: 4_000 })
})

it("says when the account can't hold another file, and offers another try only when one can help", async () => {
  const remote = memoryDoomRemote(film)
  const create = vi.spyOn(remote, "create").mockResolvedValue({ ok: false, refusal: "limit" })
  await start(remote)
  await says(homeCopy.deckFullTitle)
  expect(host.textContent).toContain(homeCopy.deckFullBody)
  expect(host.querySelector("main button")).toBeNull()

  await act(async () => root.unmount())
  root = createRoot(host)
  create.mockRestore()
  vi.spyOn(remote, "create").mockRejectedValueOnce(new TypeError("offline"))
  await start(remote)
  await says(homeCopy.deckFullTitle)
  const again = host.querySelector<HTMLElement>("main button")!
  expect(again.textContent).toBe(productCopy.payTryAgain)
  await act(async () => again.click())
  await says(filmCopy.start.opening.title)
})
