import { productDefaults } from "@airdesign/catalog"
import { act } from "react"
import { afterAll, afterEach, expect, it, vi } from "vitest"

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
    IS_REACT_ACT_ENVIRONMENT: true,
  }))
    vi.stubGlobal(key, value)
  return window
})

const { createRoot } = await import("react-dom/client")
const { tellVideosOpen } = await import("@/lib/new-file")
tellVideosOpen({ videos: true })
const { NewFileButton } = await import("@/decks/new-file-button")
const { homeCopy, sizeWords } = await import("@/copy/home-copy")

const host = document.createElement("div")
document.body.append(host)
const root = createRoot(host)

afterEach(() => act(async () => root.render(null)))
afterAll(() => {
  page.close()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const items = () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]

it("offers no video while videos are closed", async () => {
  tellVideosOpen({})
  await act(async () => root.render(<NewFileButton />))
  await act(async () => host.querySelector("button")?.click())
  const { deck, page: sheet } = homeCopy.kinds
  expect(items().map((item) => item.textContent)).toEqual([deck, sheet])
  tellVideosOpen({ videos: true })
})

it("offers a video's shapes once videos are open, with Auto on top", async () => {
  const onNew = vi.fn()
  await act(async () => root.render(<NewFileButton onNew={onNew} />))
  await act(async () => host.querySelector("button")?.click())
  const kinds = Object.values(homeCopy.kinds)
  expect(items().map((item) => item.textContent)).toEqual(kinds)
  await act(async () => items()[2]?.click())
  await act(() => vi.waitFor(() => expect(items().length).toBeGreaterThan(kinds.length)))
  const shapes = items().slice(kinds.length)
  expect(shapes.map((item) => item.textContent)).toEqual([
    homeCopy.autoSize + homeCopy.autoSizeNote,
    ...productDefaults.motion.formats.map((format) => Object.values(sizeWords.motion[format]).join("")),
  ])
  await act(async () => shapes[2]?.click())
  expect(onNew.mock.calls).toEqual([[{ product: "motion", format: "tall" }]])
})
