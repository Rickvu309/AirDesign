import { afterAll, afterEach, expect, it, vi } from "vitest"
import { createWall } from "./wall"

const page = await vi.hoisted(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as { JSDOM: new () => { window: Window & typeof globalThis } }
  const { window } = new JSDOM()
  vi.stubGlobal("window", window)
  vi.stubGlobal("document", window.document)
  vi.stubGlobal("cancelAnimationFrame", () => undefined)
  return window
})

afterEach(() => vi.restoreAllMocks())
afterAll(() => {
  vi.unstubAllGlobals()
  page.close()
})

function wallOf(count: number) {
  const root = document.createElement("section")
  const decks = Array.from({ length: count }, (_, index) => `file-${String(index)}`)
  root.innerHTML = decks
    .map((deck) => `<article data-deck="${deck}"><div data-wall-art></div><div data-wall-label></div></article>`)
    .join("")
  document.body.replaceChildren(root)
  const steps: ("measured" | "moved")[] = []
  vi.spyOn(page.HTMLElement.prototype, "offsetHeight", "get").mockImplementation(() => {
    steps.push("measured")
    return 46
  })
  for (const article of root.querySelectorAll<HTMLElement>("article")) {
    const { style } = article
    vi.spyOn(article, "style", "get").mockImplementation(() => {
      steps.push("moved")
      return style
    })
  }
  const searches = vi.spyOn(root, "querySelectorAll")
  const wall = createWall(root, { onGone: () => undefined, onDrop: () => undefined })
  const rows = decks.map((deck) => ({ height: 100, items: [{ deck, width: 100, height: 100 }] }))
  wall.place(rows, 100, false, "start")
  return { root, steps, searches: searches.mock.calls.length }
}

it("measures every title before it moves a file, so the browser lays the page out once", () => {
  const { steps } = wallOf(40)
  expect(steps.filter((step) => step === "measured").length).toBeGreaterThanOrEqual(40)
  expect(steps.lastIndexOf("measured")).toBeLessThan(steps.indexOf("moved"))
})

it("looks the page over as often for many files as for a few", () => {
  expect(wallOf(80).searches).toBe(wallOf(4).searches)
})

it("puts each row under the title of the row above it", () => {
  const { root } = wallOf(3)
  const tops = [...root.querySelectorAll<HTMLElement>("article")].map((article) => article.style.top)
  expect(tops).toEqual(["0px", "200px", "400px"])
})
