import { deckRoutes } from "@airdesign/catalog"
import type { Product } from "@airdesign/doom"
import { act, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterAll, afterEach, expect, it, vi } from "vitest"
import { deckNotice } from "@/decks/deck-notice"
import { Home } from "@/decks/home"

const files = await vi.hoisted(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" })
  window.matchMedia = () =>
    ({ matches: true, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList
  const phoneCard = 346
  const notice = { deck: { width: 45, height: 24 }, page: { width: 40, height: 40 } }
  const boxOf = (node: Element) => {
    const slide = node.closest(".deck-reader-slide")
    if (slide !== null) return slide.getAttribute("data-product") === "page" ? notice.page : notice.deck
    const height = node.closest(".aspect-square") ? phoneCard : node.closest(".aspect-video") ? 195 : 0
    return { width: phoneCard, height }
  }
  Object.defineProperty(window.HTMLElement.prototype, "clientWidth", {
    get(this: Element) {
      return boxOf(this).width
    },
  })
  Object.defineProperty(window.HTMLElement.prototype, "clientHeight", {
    get(this: Element) {
      return boxOf(this).height
    },
  })
  class Seen {
    private readonly tell: (entries: { isIntersecting: boolean }[]) => void
    constructor(tell: (entries: { isIntersecting: boolean }[]) => void) {
      this.tell = tell
    }
    observe() {
      this.tell([{ isIntersecting: true }])
    }
    disconnect() {}
  }
  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    IntersectionObserver: Seen,
    requestAnimationFrame: (run: FrameRequestCallback) => {
      run(0)
      return 1
    },
    cancelAnimationFrame: () => undefined,
    IS_REACT_ACT_ENVIRONMENT: true,
  }))
    vi.stubGlobal(key, value)
  return {
    close: () => window.close(),
    sizes: {
      Story: { width: 1080, height: 1920 },
      Square: { width: 1080, height: 1080 },
      A4: { width: 1414, height: 2000 },
      Wide: { width: 1920, height: 1080 },
      Classic: { width: 1440, height: 1080 },
    } as Record<string, { width: number; height: number }>,
  }
})

vi.mock("@/decks/thumbnail-paint", () => ({
  thumbnailWidth: 640,
  deckThumbnail: async (deck: string) => ({ markup: "<p></p>", size: files.sizes[deck] }),
}))

let root: Root | undefined
let host: HTMLDivElement

afterEach(async () => {
  await act(async () => root?.unmount())
  host.remove()
})
afterAll(() => {
  files.close()
  vi.unstubAllGlobals()
})

async function show(node: ReactNode) {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root?.render(node))
}

function paintedIn(node: Element | null | undefined) {
  const { width, height } = node?.querySelector<HTMLElement>("[data-deck-thumbnail]")?.style ?? {}
  return [width, height].map((side) => Math.round(Number.parseFloat(side ?? "")))
}

const productOf = (name: string): Product | undefined =>
  name === "Classic" ? undefined : name === "Wide" ? "deck" : "page"

for (const section of ["recents", "trash"] as const)
  it(`shows a page whole on a square phone card and a deck edge to edge in ${section}`, async () => {
    const listed = Object.keys(files.sizes).map((name) => ({
      deck: name,
      name,
      edited: "2026-12-20T00:00:00.000Z",
      created: "2026-12-01T00:00:00.000Z",
      trashed: "2026-12-20T00:00:00.000Z",
      product: productOf(name),
      doom: { rev: 1 },
    }))
    vi.stubGlobal("fetch", async (url: string) =>
      Response.json(
        url.endsWith(deckRoutes.list.path)
          ? { ok: true, account: { email: "person@example.com" }, decks: listed, trash: listed }
          : { ok: false },
      ),
    )
    await show(<Home mobile section={section} navigate={() => undefined} />)
    const card = (name: string) => paintedIn(host.querySelector(`[data-deck="${name}"]`))
    expect(card("Story")).toEqual([176, 313])
    expect(card("Square")).toEqual([314, 314])
    expect(card("A4")).toEqual([221, 313])
    expect(card("Wide")).toEqual([346, 195])
    expect(card("Classic")).toEqual([260, 195])
  })

for (const [name, painted] of Object.entries({
  Story: [19, 34],
  Square: [34, 34],
  A4: [24, 34],
  Wide: [42, 24],
  Classic: [32, 24],
}))
  it(`draws ${name} at its own shape in the notice`, async () => {
    const product = productOf(name)
    const file = { deck: name, name, doom: { rev: 1 }, ...(product === undefined ? {} : { product }) }
    await show(deckNotice(file, "moving").preview)
    expect(paintedIn(host)).toEqual(painted)
  })
