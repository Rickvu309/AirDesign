import { act } from "react"
import type { Root } from "react-dom/client"
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest"
import { daydreamCopy } from "@/copy/daydream-copy"
import { productCopy } from "@/copy/product-copy"

type Stage = { width: number; height: number; roomy: boolean; reduced: boolean; hidden: boolean }
const wide: Stage = { width: 1200, height: 900, roomy: true, reduced: false, hidden: false }

let host: HTMLDivElement
let root: Root
let stage = wide
let clock = 0
let resized: () => void = () => undefined
const frames = new Map<number, FrameRequestCallback>()
const animated: Element[] = []
const described: string[] = []

const rect = (x: number, y: number, width: number, height: number) => new window.DOMRect(x, y, width, height)

function placed(this: Element): DOMRect {
  const middle = stage.width / 2
  if (this.matches('[data-part="sky"]')) return rect(0, 0, stage.width, stage.height)
  if (this.matches("form")) return rect(middle - 360, 405, 720, 210)
  if (this.matches("h1")) return rect(middle - 210, 305, 420, 50)
  if (this.nextElementSibling?.matches("h1")) return rect(middle - 20, 240, 40, 40)
  return rect(0, 0, 0, 0)
}

const name = "jsdom"
const { JSDOM } = (await import(name)) as {
  JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
}
const { window } = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/aira" })
Object.assign(window, {
  matchMedia: (query: string) => ({
    matches: query.includes("reduced-motion") ? query.includes("no-preference") !== stage.reduced : stage.roomy,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }),
})
Object.defineProperty(window.document, "fonts", { value: { ready: Promise.resolve() } })
Object.defineProperty(window.document, "hidden", { get: () => stage.hidden })
Object.assign(window.HTMLCanvasElement.prototype, { getContext: () => null })
Object.assign(window.Element.prototype, {
  getBoundingClientRect: placed,
  setPointerCapture: () => undefined,
  animate(this: Element) {
    animated.push(this)
    return { finished: Promise.resolve(), cancel: () => undefined }
  },
})
let asked = 0
for (const [key, value] of Object.entries({
  window,
  document: window.document,
  HTMLElement: window.HTMLElement,
  HTMLTextAreaElement: window.HTMLTextAreaElement,
  Element: window.Element,
  Node: window.Node,
  Event: window.Event,
  KeyboardEvent: window.KeyboardEvent,
  AbortController: window.AbortController,
  getComputedStyle: window.getComputedStyle.bind(window),
  requestAnimationFrame: (callback: FrameRequestCallback) => {
    frames.set((asked += 1), callback)
    return asked
  },
  cancelAnimationFrame: (id: number) => frames.delete(id),
  ResizeObserver: class {
    constructor(callback: () => void) {
      resized = callback
    }
    observe() {}
    disconnect() {}
  },
  fetch: async () => new Response(null, { status: 404 }),
  IS_REACT_ACT_ENVIRONMENT: true,
}))
  vi.stubGlobal(key, value)
Object.assign(window, { requestAnimationFrame, cancelAnimationFrame })
const { createRoot } = await import("react-dom/client")
const { AiraStart } = await import("@/decks/aira-page")

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
})

afterEach(async () => {
  if (root) await act(async () => root.unmount())
  host?.remove()
  vi.useRealTimers()
  stage = wide
  frames.clear()
  animated.length = 0
  described.length = 0
})

afterAll(() => {
  window.close()
  vi.unstubAllGlobals()
})

async function drawFrames(count: number) {
  for (let drawn = 0; drawn < count && frames.size > 0; drawn += 1) {
    const due = [...frames.values()]
    frames.clear()
    clock += 16
    await act(async () => {
      for (const each of due) each(clock)
    })
  }
}

const pass = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms))
const space = () => host.querySelector<HTMLElement>("[data-daydream]")
const slides = () => [...host.querySelectorAll<HTMLElement>('[data-slide][data-phase="here"]')]
const exits = () => document.querySelectorAll('[data-daydream="exit"]')
const field = () => host.querySelector<HTMLTextAreaElement>(`textarea[aria-label="${productCopy.describeDeck}"]`)!

async function show(change: Partial<Stage> = {}, initial?: string) {
  stage = { ...wide, ...change }
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () =>
    root.render(
      <AiraStart
        initial={initial}
        onDescribe={(text) => {
          expect(exits()).toHaveLength(0)
          described.push(text)
        }}
      />,
    ),
  )
  await drawFrames(1)
  await act(async () => vi.dynamicImportSettled())
  await pass(1000)
  await drawFrames(2)
}

async function type(text: string) {
  const set = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!
  await act(async () => {
    set.call(field(), text)
    field().dispatchEvent(new window.Event("input", { bubbles: true }))
  })
  await pass(500)
}

async function press(slide: HTMLElement) {
  for (const kind of ["pointerdown", "pointerup"])
    await act(async () =>
      slide.dispatchEvent(new window.PointerEvent(kind, { bubbles: true, pointerId: 1, clientX: 300, clientY: 800 })),
    )
}

it("dreams once before a person types, then rests", async () => {
  await show()
  expect(space()?.dataset.daydream).toBe("dreaming")
  expect(slides().length).toBeGreaterThan(3)
  const first = slides().map((slide) => slide.dataset.slide)
  await pass(60_000)
  await drawFrames(2000)
  expect(frames.size).toBe(0)
  expect(slides().map((slide) => slide.dataset.slide)).toEqual(first)
})

it("pops the dream on the first key and draws the person's own words", async () => {
  await show()
  const dreamed = slides().map((slide) => slide.dataset.slide)
  await type("Launch plan")
  expect(slides().some((slide) => dreamed.includes(slide.dataset.slide))).toBe(false)
  expect(slides()[0]?.textContent).toContain("Launch")
  expect(host.textContent).toContain(daydreamCopy.note)
})

it("keeps a slide for a word still typed, folds the one deleted, and dreams again once empty", async () => {
  await show()
  await type("Launch budget")
  const both = slides().map((slide) => slide.dataset.slide)
  await type("Launch")
  const kept = slides().map((slide) => slide.dataset.slide)
  expect(kept.length).toBe(both.length - 1)
  expect(both).toEqual(expect.arrayContaining(kept))
  await type("")
  expect(host.textContent).not.toContain(daydreamCopy.note)
  await pass(2000)
  expect(space()?.dataset.daydream).toBe("dreaming")
})

it("draws the words handed back to a person who left before the editor opened", async () => {
  await show({}, "Quarterly revenue")
  expect(space()?.dataset.daydream).toBe("following")
  expect(slides()[0]?.textContent).toContain("Quarterly")
})

it("sends at once, then clears its own farewell from the page", async () => {
  await show()
  await type("Launch plan")
  await drawFrames(30)
  await act(async () => {
    field().dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }))
  })
  expect(described).toEqual(["Launch plan"])
  expect(exits()).toHaveLength(1)
  await act(async () => root.render(null))
  expect(exits()).toHaveLength(1)
  await pass(700)
  expect(exits()).toHaveLength(0)
})

it("shows finished slides and moves nothing for a person who asked for less motion", async () => {
  await show({ reduced: true })
  await type("Launch plan")
  expect(slides().length).toBeGreaterThan(1)
  expect(slides().every((slide) => slide.style.transform !== "")).toBe(true)
  await act(async () => {
    field().dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }))
  })
  expect(described).toEqual(["Launch plan"])
  expect(exits()).toHaveLength(0)
  expect(animated).toHaveLength(0)
  expect(frames.size).toBe(0)
})

it("draws no frame while the tab is hidden, and goes on when it is seen again", async () => {
  await show()
  expect(frames.size).toBe(1)
  stage = { ...stage, hidden: true }
  document.dispatchEvent(new window.Event("visibilitychange"))
  expect(frames.size).toBe(0)
  stage = { ...stage, hidden: false }
  document.dispatchEvent(new window.Event("visibilitychange"))
  expect(frames.size).toBe(1)
})

it.each([
  "<script>alert(1)</script><img src=x onerror=alert(1)>",
  "Kế hoạch ra mắt",
  "发布计划 と 発表",
  "خطة الإطلاق",
  "แผนงาน",
  "🎉🎉 $4.2m 87% ???",
  "word ".repeat(400),
])("draws %j as plain words", async (text) => {
  await show()
  await type(text)
  expect(space()?.querySelector("script, img")).toBeNull()
  expect(slides()[0]?.textContent).toContain(text.trim().split(/\s+/)[0]!.slice(0, 20))
})

it("stays out of the way of the keyboard, a screen reader and the prompt's focus", async () => {
  await show()
  await type("Launch plan")
  expect(space()?.querySelectorAll("a, button, input, [tabindex], [contenteditable]")).toHaveLength(0)
  expect(slides().every((slide) => slide.closest('[aria-hidden="true"]') !== null)).toBe(true)
  const down = new window.MouseEvent("mousedown", { bubbles: true, cancelable: true })
  slides()[0]!.dispatchEvent(down)
  expect(down.defaultPrevented).toBe(true)
})

it("turns a slide over to another look when it is pressed", async () => {
  await show()
  await type("Launch plan")
  const slide = slides().at(-1)!
  const lookOf = () => slide.querySelector<HTMLElement>('[data-part="card"]')?.dataset.look
  const before = lookOf()
  await press(slide)
  expect(lookOf()).not.toBe(before)
})

it("shows fewer slides in a narrow window, and none where the prompt fills a low one", async () => {
  await show()
  await type("Launch plan budget team growth pricing customers")
  const many = slides().length
  stage = { ...stage, width: 800 }
  await act(async () => resized())
  expect(slides().length).toBeLessThan(many)
  stage = { ...stage, height: 700 }
  await act(async () => resized())
  expect(slides()).toHaveLength(0)
  expect(field().value).toContain("Launch plan")
})

it("adds nothing on a window as narrow as a phone", async () => {
  await show({ roomy: false })
  expect(space()).toBeNull()
})
