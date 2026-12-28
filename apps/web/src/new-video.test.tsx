import { deckRoutes } from "@airdesign/catalog"
import { act } from "react"
import { afterAll, expect, it, vi } from "vitest"

const page = await vi.hoisted(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM('<!doctype html><html dir="ltr"><body></body></html>', { url: "http://localhost/" })
  window.matchMedia = () =>
    ({ matches: true, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList
  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    navigator: window.navigator,
    history: window.history,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: (run: FrameRequestCallback) => setTimeout(() => run(0), 0),
    cancelAnimationFrame: (id: number) => clearTimeout(id),
    IS_REACT_ACT_ENVIRONMENT: true,
  }))
    vi.stubGlobal(key, value)
  return window
})
let videos: { readonly videos?: boolean } = { videos: true }
vi.stubGlobal("fetch", async (path: string) =>
  Response.json(
    path === deckRoutes.list.path
      ? { ok: true, account: { email: "person@example.com", ...videos }, decks: [], trash: [] }
      : {},
  ),
)

const { createRoot } = await import("react-dom/client")
const { newFilePath, newFileStart, tellVideosOpen } = await import("@/lib/new-file")
tellVideosOpen({ videos: true })
const { default: App } = await import("@/App")
const { Home } = await import("@/decks/home")

const host = document.createElement("div")
document.body.append(host)

afterAll(() => {
  page.close()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it("starts a video from Files on a phone, once videos are open", async () => {
  const opened: string[] = []
  const root = createRoot(host)
  await act(async () => root.render(<Home mobile navigate={(path) => opened.push(path)} />))
  await act(async () => host.querySelector<HTMLElement>("[data-new-video]")!.click())
  expect(opened.map((path) => newFileStart(new URL(path, page.location.origin).search))).toEqual([
    { product: "motion" },
  ])
  await act(async () => root.unmount())
})

it("shows and hides the way to a new video as the server opens and closes it, in a tab that stays open", async () => {
  const root = createRoot(host)
  const seen: boolean[] = []
  const start = newFilePath({ product: "motion" })
  tellVideosOpen({})
  videos = {}
  await act(async () => root.render(<Home mobile navigate={() => undefined} />))
  for (const answer of [{}, { videos: true }, {}]) {
    videos = answer
    await act(async () => void page.dispatchEvent(new page.Event("focus")))
    seen.push(host.querySelector("[data-new-video]") !== null)
    expect(newFileStart(new URL(start, page.location.origin).search).product === "motion").toBe(seen.at(-1))
  }
  expect(seen).toEqual([false, true, false])
  await act(async () => root.unmount())
  videos = { videos: true }
  tellVideosOpen(videos)
})

it("opens a new video on a phone, and leads every other new file back to Files", async () => {
  for (const [product, shown] of [
    ["page", "[data-mobile-home]"],
    ["motion", "[data-mobile-deck]"],
  ] as const) {
    page.history.replaceState(null, "", newFilePath({ product }))
    const root = createRoot(host)
    await act(async () => root.render(<App />))
    await vi.waitFor(
      async () => {
        await act(async () => new Promise((resolve) => setTimeout(resolve, 20)))
        expect(host.querySelector(shown)).not.toBeNull()
      },
      { timeout: 4_000 },
    )
    await act(async () => root.unmount())
  }
})
