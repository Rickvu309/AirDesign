import { doomFromTree } from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { memoryDoomRemote } from "@airdesign/live"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { slideViewCopy } from "@/copy/slide-view-copy"
import { DeckView, type Shell } from "./deck-view"

const id = "trips"

let host: HTMLDivElement
let root: Root
let browser: Window & typeof globalThis
let room = { width: 700, height: 560 }

beforeEach(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  browser = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" }).window
  Object.defineProperties(browser.HTMLElement.prototype, {
    clientWidth: { get: () => room.width },
    clientHeight: { get: () => room.height },
    scrollIntoView: { value: () => undefined },
    animate: { value: () => undefined },
  })
  Object.defineProperty(browser, "matchMedia", {
    value: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
  })
  for (const [key, value] of Object.entries({
    window: browser,
    location: browser.location,
    document: browser.document,
    HTMLElement: browser.HTMLElement,
    Element: browser.Element,
    Node: browser.Node,
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    IS_REACT_ACT_ENVIRONMENT: true,
    requestAnimationFrame: (): number => 0,
    cancelAnimationFrame: (): void => undefined,
  })) {
    vi.stubGlobal(key, value)
  }
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  browser.close()
  vi.unstubAllGlobals()
})

function find<T extends Element>(selector: string): T {
  const element = host.querySelector<T>(selector)
  if (element === null) throw new Error(`Missing ${selector}`)
  return element
}
const slide = () => find<HTMLElement>("[data-view-slide]")

async function open(shell: Shell, size: { readonly w: number; readonly h: number; readonly product?: "page" }) {
  const slides = [{ children: [] }, { children: [] }, { children: [] }]
  const remote = memoryDoomRemote(doomFromTree({ theme: testTheme, slides, size }).edit)
  expect((await remote.create({ deck: id })).ok).toBe(true)
  await act(async () => root.render(<DeckView shown={{ deck: id }} remote={remote} shell={shell} />))
}

const story = { w: 1080, h: 1920, product: "page" } as const
const square = { w: 1080, h: 1080, product: "page" } as const
const a4 = { w: 1414, h: 2000, product: "page" } as const
const wideDeck = { w: 1920, h: 1080 } as const
const classicDeck = { w: 1440, h: 1080 } as const
const drawn = (element: HTMLElement) => [element.style.width, element.style.height]

it.each([
  { name: "a Story", size: story, asked: 560, shown: ["297px", "528px"], sheet: true },
  { name: "an A4 page", size: a4, asked: 560, shown: ["373px", "528px"], sheet: true },
  { name: "a Square", size: square, asked: 560, shown: ["528px", "528px"], sheet: true },
  { name: "a wide deck", size: wideDeck, asked: 394, shown: ["700px", "394px"], sheet: false },
  { name: "a 4:3 deck", size: classicDeck, asked: 525, shown: ["700px", "525px"], sheet: false },
])("asks for a card that holds $name whole", async ({ size, asked, shown, sheet }) => {
  room = { width: 700, height: asked }
  const fitHeight = vi.fn<(height: number) => void>()
  await open({ fitHeight }, size)
  expect(fitHeight).toHaveBeenLastCalledWith(asked)
  expect(drawn(slide())).toEqual(shown)
  expect(slide().classList.contains("deck-view-paper")).toBe(sheet)
})

it("fills a narrow card edge to edge with an A4 page that needs no bound", async () => {
  room = { width: 391, height: 553 }
  const fitHeight = vi.fn<(height: number) => void>()
  await open({ fitHeight }, a4)
  expect(fitHeight).toHaveBeenLastCalledWith(553)
  expect(slide().classList.contains("deck-view-paper")).toBe(false)
})

it("shows a page as a whole sheet when the host caps the card, and leaves a deck edge to edge", async () => {
  room = { width: 700, height: 260 }
  await open({ fitHeight: () => undefined }, square)
  expect(drawn(slide())).toEqual(["228px", "228px"])
  expect(slide().classList.contains("deck-view-paper")).toBe(true)
  await act(async () => root.render(null))
  await open({ fitHeight: () => undefined }, wideDeck)
  expect(drawn(slide())).toEqual(["462px", "260px"])
  expect(slide().classList.contains("deck-view-paper")).toBe(false)
})

it.each([
  { name: "a Story", size: story, preview: ["23px", "41px"], page: ["389px", "692px"] },
  { name: "an A4 page", size: a4, preview: ["29px", "41px"], page: ["489px", "692px"] },
  { name: "a Square", size: square, preview: ["42px", "42px"], page: ["692px", "692px"] },
  { name: "a wide deck", size: wideDeck, preview: ["56px", "31.5px"], page: ["1120px", "630px"] },
  { name: "a 4:3 deck", size: classicDeck, preview: ["56px", "42px"], page: ["944px", "708px"] },
])("keeps the previews of $name clear of the slide below them", async ({ size, preview, page }) => {
  room = { width: 1200, height: 800 }
  await open({ displayMode: "fullscreen" }, size)
  const { slidesView } = slideViewCopy[size.h < size.w ? "deck" : "page"]
  const toSlides = `[data-island-layer="grid"] button[aria-label="${slidesView}"]`
  await act(async () => find<HTMLButtonElement>(toSlides).click())
  expect(drawn(find<HTMLElement>("[data-view-thumb] + [data-slide-card]"))).toEqual(preview)
  expect(drawn(slide())).toEqual(page)
})
