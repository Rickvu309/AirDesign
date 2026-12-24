import { act } from "react"
import type { Root } from "react-dom/client"
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest"
import { productCopy } from "@/copy/product-copy"

let host: HTMLDivElement
let root: Root
let calm = false
let now = 0
let waiting: FrameRequestCallback[] = []

const pen = new Proxy(
  { measureText: () => ({ width: 20, fontBoundingBoxAscent: 38, fontBoundingBoxDescent: 10 }) },
  { get: (target, name) => Reflect.get(target, name) ?? (() => undefined) },
)

const name = "jsdom"
const { JSDOM } = (await import(name)) as {
  JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
}
const { window } = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/aira" })
Object.defineProperty(window.document, "fonts", { value: { ready: Promise.resolve() } })
window.matchMedia = ((query: string) => ({ matches: query.includes("no-preference") !== calm })) as never
for (const [key, value] of Object.entries({
  window,
  document: window.document,
  HTMLElement: window.HTMLElement,
  HTMLTextAreaElement: window.HTMLTextAreaElement,
  Element: window.Element,
  Node: window.Node,
  Event: window.Event,
  getComputedStyle: window.getComputedStyle.bind(window),
  Path2D: class {},
  IS_REACT_ACT_ENVIRONMENT: true,
}))
  vi.stubGlobal(key, value)
const { createRoot } = await import("react-dom/client")
const { AiraStart } = await import("@/decks/aira-page")

beforeEach(() => {
  calm = false
  now = 0
  waiting = []
  window.requestAnimationFrame = (draw) => waiting.push(draw)
  window.cancelAnimationFrame = () => {
    waiting = []
  }
  window.HTMLCanvasElement.prototype.getContext = (() => pen) as never
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

afterAll(() => {
  window.close()
  vi.unstubAllGlobals()
})

async function show(initial = "") {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root.render(<AiraStart initial={initial} onDescribe={() => undefined} />))
}

function play(seconds: number) {
  for (let frame = 0; frame < seconds * 60; frame += 1) {
    now += 1000 / 60
    const drawn = waiting
    waiting = []
    for (const draw of drawn) draw(now)
  }
}

const showing = () => host.querySelector("[data-showing]") !== null
const began = () => vi.waitFor(() => expect(showing()).toBe(true))
const goToBox = () => act(async () => host.querySelector("textarea")?.focus())
const settled = () => new Promise((done) => setTimeout(done, 50))

it("plays once over the headline and rests on its last picture", async () => {
  await show()
  await began()
  play(12)
  expect(waiting).toHaveLength(1)
  play(9)
  expect(waiting).toEqual([])
  await goToBox()
  expect(showing()).toBe(true)
})

it("keeps the headline a real heading while the show plays", async () => {
  await show()
  await began()
  play(7)
  expect(host.querySelector("h1")?.textContent).toBe(productCopy.storyHeadline)
  expect(host.querySelector("[data-headline-show]")?.getAttribute("aria-hidden")).toBe("true")
})

it("gives way to the plain headline once the person goes to the box", async () => {
  await show()
  await began()
  play(7)
  await goToBox()
  expect(showing()).toBe(false)
  expect(waiting).toEqual([])
})

it("does not start for a person who went to the box while it loaded", async () => {
  await show()
  await goToBox()
  await settled()
  expect(showing()).toBe(false)
})

it("stays still for a person who came back to their words", async () => {
  await show("A board update")
  await settled()
  expect(showing()).toBe(false)
})

it("stays still under reduced motion", async () => {
  calm = true
  await show()
  await settled()
  expect(showing()).toBe(false)
})
