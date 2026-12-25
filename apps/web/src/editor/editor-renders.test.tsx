import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { memoryDoomRemote, memoryStorage } from "@airdesign/live"
import { Profiler, act, type ComponentProps } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterAll, beforeAll, expect, it, vi } from "vitest"
import { productFormats } from "@airdesign/taste"
import { airaChat } from "@/aira/aira-loop"
import { airaStarters } from "@/copy/aira-copy"
import { slideListCopy, slideMenuCopy, slideSkipCopy } from "@/copy/slide-list-copy"

const hooks = vi.hoisted(() => {
  const calls = new Map<string, number>()
  const counted =
    <A extends unknown[], R>(name: string, hook: (...args: A) => R) =>
    (...args: A): R => {
      calls.set(name, (calls.get(name) ?? 0) + 1)
      return hook(...args)
    }
  return { calls, counted }
})

vi.mock("@airdesign/render", async (actual) => {
  const real = await actual<typeof import("@airdesign/render")>()
  return { ...real, useSlideViews: hooks.counted("useSlideViews", real.useSlideViews) }
})
vi.mock("./slide-list/use-slide-strip", async (actual) => {
  const real = await actual<typeof import("./slide-list/index")>()
  return { ...real, useSlideStrip: hooks.counted("useSlideStrip", real.useSlideStrip) }
})
vi.mock("./deck-session/use-agent-slide", async (actual) => {
  const real = await actual<typeof import("./deck-session/index")>()
  return { ...real, useAgentSlide: hooks.counted("useAgentSlide", real.useAgentSlide) }
})

const deck = "renders"
const box = (x: number) => ({ x, y: 40, w: 200, h: 120, rotation: 0, flipH: false, flipV: false })
const shape = (x: number) =>
  ({
    type: "shape",
    props: {
      box: box(x),
      geometry: { kind: "preset", name: "rect" },
      fills: [{ kind: "solid", color: { var: "accent1" } }],
    },
  }) as const
const grown = doom.doomFromTree({
  theme: testTheme,
  slides: Array.from({ length: 40 }, () => ({ children: [shape(40), shape(400)] })),
})
const replied = (asked: string) => ({
  asked,
  steps: [{ kind: "text" as const, text: `Done: **${asked}**, with a [source](https://example.com).` }],
  end: "done" as const,
  runs: [],
})
const slideIds = doom.slidesOf(grown.doom).map(({ id }) => id)
const row = (at: number) => ({
  key: `row-${String(at)}`,
  job: "results",
  title: `Slide ${String(at + 1)}`,
  state: "done" as const,
  slide: slideIds[at],
  attempts: 1,
  looked: true,
})
const planned = {
  ...replied("Plan two slides"),
  run: { brief: { audience: "Board", answer: "Growth", style: "Quiet" }, rows: [row(5), row(9)] },
}
const chat = { ...airaChat(deck), exchanges: [replied("Tighten the title"), replied("Add a chart"), planned] }

type Fiber = {
  readonly tag: number
  readonly type: unknown
  readonly memoizedProps: { readonly slide?: unknown } | null
  readonly flags: number
  readonly child: Fiber | null
  readonly sibling: Fiber | null
  readonly alternate: Fiber | null
}

const functionTag = 0
const simpleMemoTag = 15
const performedWork = 1
const watched = new Set([
  "Editing",
  "DoomCanvas",
  "SlideItem",
  "SlideNotes",
  "DesignPanel",
  "AiraDeckPanel",
  "AiraPanel",
  "ExchangeView",
  "MessageResponse",
  "MenuRoot",
  "PopoverRoot",
])
const runCards = new Map([
  [slideIds[5], "Thumb slide 6"],
  [slideIds[9], "Thumb slide 10"],
])
const watchedHooks = ["useSlideStrip", "useSlideViews", "useAgentSlide"]
const gridWatched = new Set(["GridCard"])
const layersWatched = new Set(["NodeArt"])
let watching = watched

function counted(fiber: Fiber, counts: Map<string, number>): void {
  const name =
    (fiber.tag === functionTag || fiber.tag === simpleMemoTag) && typeof fiber.type === "function"
      ? fiber.type.name
      : ""
  const rendered = fiber.alternate === null || (fiber.flags & performedWork) !== 0
  const card =
    name === "Thumb" && watching === watched ? runCards.get(fiber.memoizedProps?.slide as doom.NodeId) : undefined
  const key = card ?? name
  if ((watching.has(name) || card !== undefined) && rendered) counts.set(key, (counts.get(key) ?? 0) + 1)
  if (fiber.alternate !== null && fiber.child === fiber.alternate.child) return
  for (let child = fiber.child; child !== null; child = child.sibling) counted(child, counts)
}

let browser: Window & typeof globalThis
let host: HTMLDivElement
let root: Root | undefined
let counts = new Map<string, number>()
let canvasWidth = 900
const resized = new Set<() => void>()

function rootFiber(): Fiber {
  const key = Object.keys(host).find((name) => name.startsWith("__reactContainer$")) ?? ""
  return (host as unknown as Record<string, { stateNode: { current: Fiber } }>)[key]!.stateNode.current
}

async function settle() {
  for (let round = 0; round < 10; round += 1) await act(async () => new Promise((done) => setTimeout(done, 5)))
}

async function rendersOf(event: () => unknown) {
  counts = new Map()
  hooks.calls.clear()
  await act(async () => {
    await event()
  })
  await settle()
  return Object.fromEntries([
    ...[...watching, ...(watching === watched ? runCards.values() : [])].map((name) => [name, counts.get(name) ?? 0]),
    ...(watching === watched ? watchedHooks.map((name) => [name, hooks.calls.get(name) ?? 0]) : []),
  ])
}

function press(key: string, options: KeyboardEventInit = {}) {
  browser.dispatchEvent(new browser.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options }))
}

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: object) => { window: Window & typeof globalThis }
  }
  browser = new JSDOM("<!doctype html><html><body></body></html>", {
    url: `http://localhost/s/${deck}`,
    pretendToBeVisual: true,
  }).window
  Object.defineProperties(browser.HTMLElement.prototype, {
    clientWidth: { configurable: true, get: () => canvasWidth },
    clientHeight: { configurable: true, get: () => 700 },
    offsetWidth: { configurable: true, get: () => canvasWidth },
    offsetHeight: { configurable: true, get: () => 700 },
    scrollIntoView: { value: () => undefined },
    scrollTo: { value: () => undefined },
    setPointerCapture: { value: () => undefined },
    hasPointerCapture: { value: () => false },
  })
  Object.defineProperty(browser, "matchMedia", {
    value: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  })
  for (const [key, value] of Object.entries({
    window: browser,
    location: browser.location,
    history: browser.history,
    navigator: browser.navigator,
    document: browser.document,
    localStorage: browser.localStorage,
    sessionStorage: browser.sessionStorage,
    HTMLElement: browser.HTMLElement,
    HTMLInputElement: browser.HTMLInputElement,
    HTMLTextAreaElement: browser.HTMLTextAreaElement,
    HTMLButtonElement: browser.HTMLButtonElement,
    SVGElement: browser.SVGElement,
    Element: browser.Element,
    Node: browser.Node,
    Text: browser.Text,
    KeyboardEvent: browser.KeyboardEvent,
    MouseEvent: browser.MouseEvent,
    PointerEvent: browser.MouseEvent,
    FocusEvent: browser.FocusEvent,
    MutationObserver: browser.MutationObserver,
    NodeFilter: browser.NodeFilter,
    DOMRect: browser.DOMRect,
    getComputedStyle: browser.getComputedStyle.bind(browser),
    ResizeObserver: class {
      readonly changed: () => void
      constructor(changed: () => void) {
        this.changed = changed
      }
      observe() {
        resized.add(this.changed)
      }
      disconnect() {
        resized.delete(this.changed)
      }
    },
    IntersectionObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    IS_REACT_ACT_ENVIRONMENT: true,
    requestAnimationFrame: (paint: FrameRequestCallback) => setTimeout(() => paint(performance.now()), 0),
    cancelAnimationFrame: (handle: number) => clearTimeout(handle),
  }))
    vi.stubGlobal(key, value)
})

afterAll(async () => {
  await act(async () => root?.unmount())
  vi.unstubAllGlobals()
  browser.close()
})

it("opens 40 slides with one shell pass and renders only what a selection, an agent write, a nudge or a resize changes", async () => {
  const remote = memoryDoomRemote(grown.edit)
  expect((await remote.create({ deck })).ok).toBe(true)
  const { Editor } = await import("./editor")
  host = browser.document.createElement("div")
  browser.document.body.append(host)
  const shown = createRoot(host)
  root = shown
  const measured = vi.spyOn(browser.Element.prototype, "getBoundingClientRect")
  const opened = await rendersOf(() =>
    shown.render(
      <Profiler id="editor" onRender={() => counted(rootFiber(), counts)}>
        <Editor id={deck} open={{ remote, storage: memoryStorage() }} start={{ panel: "design", aira: { chat } }} />
      </Profiler>,
    ),
  )
  expect(opened).toEqual({
    Editing: 1,
    DoomCanvas: 1,
    SlideItem: 40,
    SlideNotes: 2,
    DesignPanel: 1,
    AiraDeckPanel: 1,
    AiraPanel: 2,
    ExchangeView: 6,
    MessageResponse: 2,
    MenuRoot: 9,
    PopoverRoot: 4,
    "Thumb slide 6": 2,
    "Thumb slide 10": 2,
    useSlideStrip: 1,
    useSlideViews: 2,
    useAgentSlide: 1,
  })
  expect(measured.mock.contexts.filter((element) => (element as Element).matches("[data-new-slide-layouts]"))).toEqual(
    [],
  )
  measured.mockRestore()
  expect(host.querySelectorAll("[data-slide-item]")).toHaveLength(40)
  expect(host.querySelectorAll(".message-response")).toHaveLength(2)
  expect(host.querySelectorAll("[data-aira-plan-rows] [data-aira-slide]")).toHaveLength(2)

  expect(await rendersOf(() => press("a", { code: "KeyA", ctrlKey: true }))).toEqual({
    Editing: 1,
    DoomCanvas: 1,
    SlideItem: 0,
    SlideNotes: 0,
    DesignPanel: 1,
    AiraDeckPanel: 1,
    AiraPanel: 1,
    ExchangeView: 3,
    MessageResponse: 0,
    MenuRoot: 6,
    PopoverRoot: 4,
    "Thumb slide 6": 1,
    "Thumb slide 10": 1,
    useSlideStrip: 1,
    useSlideViews: 1,
    useAgentSlide: 1,
  })

  const [, sixth] = doom.slidesOf(grown.doom).slice(4)
  const [moved] = doom.childrenOf(grown.doom, sixth!.id)
  const agentWrite = await rendersOf(() =>
    remote.edit({
      deck,
      edit: {
        once: "agent-box",
        author: { kind: "agent", id: "aira", run: "r1" },
        phase: "start",
        writes: [{ node: moved!.id, prop: "box", value: box(60) }],
      },
    }),
  )
  expect(agentWrite).toEqual({
    Editing: 0,
    DoomCanvas: 0,
    SlideItem: 1,
    SlideNotes: 0,
    DesignPanel: 0,
    AiraDeckPanel: 0,
    AiraPanel: 0,
    ExchangeView: 0,
    MessageResponse: 0,
    MenuRoot: 0,
    PopoverRoot: 0,
    "Thumb slide 6": 1,
    "Thumb slide 10": 0,
    useSlideStrip: 0,
    useSlideViews: 1,
    useAgentSlide: 0,
  })

  expect(await rendersOf(() => press("ArrowRight"))).toEqual({
    Editing: 0,
    DoomCanvas: 1,
    SlideItem: 1,
    SlideNotes: 0,
    DesignPanel: 1,
    AiraDeckPanel: 0,
    AiraPanel: 0,
    ExchangeView: 0,
    MessageResponse: 0,
    MenuRoot: 2,
    PopoverRoot: 2,
    "Thumb slide 6": 0,
    "Thumb slide 10": 0,
    useSlideStrip: 0,
    useSlideViews: 1,
    useAgentSlide: 0,
  })

  canvasWidth = 700
  expect(await rendersOf(() => resized.forEach((changed) => changed()))).toEqual({
    Editing: 0,
    DoomCanvas: 1,
    SlideItem: 0,
    SlideNotes: 0,
    DesignPanel: 0,
    AiraDeckPanel: 0,
    AiraPanel: 0,
    ExchangeView: 0,
    MessageResponse: 0,
    MenuRoot: 3,
    PopoverRoot: 0,
    "Thumb slide 6": 0,
    "Thumb slide 10": 0,
    useSlideStrip: 0,
    useSlideViews: 1,
    useAgentSlide: 0,
  })
}, 60_000)

it("re-renders only the Grid card of the slide an agent write changed, also while the cards fill", async () => {
  const waiting = () => host.querySelectorAll("[data-grid-card] [data-fonts-pending]").length
  const held: FrameRequestCallback[] = []
  const paint = globalThis.requestAnimationFrame
  vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => held.push(frame))
  const release = () => {
    for (const frame of held.splice(0)) frame(performance.now())
  }
  await act(async () => root?.unmount())
  watching = gridWatched
  const gridDeck = "grid-renders"
  const remote = memoryDoomRemote(grown.edit)
  expect((await remote.create({ deck: gridDeck })).ok).toBe(true)
  const { Editor } = await import("./editor")
  host = browser.document.createElement("div")
  browser.document.body.append(host)
  const shown = createRoot(host)
  root = shown
  await rendersOf(() =>
    shown.render(
      <Profiler id="editor" onRender={() => counted(rootFiber(), counts)}>
        <Editor id={gridDeck} open={{ remote, storage: memoryStorage() }} start={{ grid: {} }} />
      </Profiler>,
    ),
  )
  expect(host.querySelectorAll("[data-grid-card]")).toHaveLength(40)
  const agentWrite = (at: number, x: number) => {
    const [moved] = doom.childrenOf(grown.doom, slideIds[at]!)
    return rendersOf(() =>
      remote.edit({
        deck: gridDeck,
        edit: {
          once: `grid-agent-box-${String(x)}`,
          author: { kind: "agent", id: "aira", run: `grid-run-${String(x)}` },
          phase: "start",
          writes: [{ node: moved!.id, prop: "box", value: box(x) }],
        },
      }),
    )
  }
  const near = waiting()
  expect(near).toBeGreaterThan(12)
  expect(await agentWrite(5, 60)).toEqual({ GridCard: 1 })
  expect({ cards: await rendersOf(release), waiting: waiting() }).toEqual({
    cards: { GridCard: 4 },
    waiting: near - 4,
  })
  expect(await agentWrite(0, 80)).toEqual({ GridCard: 1 })
  expect(await agentWrite(5, 100)).toEqual({ GridCard: 1 })
  vi.stubGlobal("requestAnimationFrame", paint)
  await vi.waitFor(async () => {
    await rendersOf(release)
    expect(waiting()).toBe(0)
  }, 30_000)
  expect(await agentWrite(5, 120)).toEqual({ GridCard: 1 })
}, 60_000)

it("paints only the layer an edit changed, once in the canvas and once in the thumbnail", async () => {
  await act(async () => root?.unmount())
  watching = layersWatched
  vi.stubGlobal("FontFace", class {})
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      readonly seen: (entries: readonly object[]) => void
      constructor(seen: (entries: readonly object[]) => void) {
        this.seen = seen
      }
      observe(target: Element) {
        this.seen([{ target, isIntersecting: true }])
      }
      unobserve() {}
      disconnect() {}
    },
  )
  Object.defineProperty(browser.document, "fonts", { configurable: true, value: new Set() })
  const crowded = doom.doomFromTree({
    theme: testTheme,
    slides: [{ children: Array.from({ length: 30 }, (_, at) => shape(at * 60)) }],
  })
  const [slide] = doom.slidesOf(crowded.doom)
  const layers = doom.childrenOf(crowded.doom, slide!.id)
  const crowdedDeck = "layer-renders"
  const remote = memoryDoomRemote(crowded.edit)
  expect((await remote.create({ deck: crowdedDeck })).ok).toBe(true)
  const { Editor } = await import("./editor")
  host = browser.document.createElement("div")
  browser.document.body.append(host)
  const shown = createRoot(host)
  root = shown
  await rendersOf(() =>
    shown.render(
      <Profiler id="editor" onRender={() => counted(rootFiber(), counts)}>
        <Editor id={crowdedDeck} open={{ remote, storage: memoryStorage() }} start={{ panel: "design" }} />
      </Profiler>,
    ),
  )
  expect(host.querySelector("[data-design-panel]")).not.toBeNull()
  expect(host.querySelectorAll(`[data-node="${layers[7]!.id}"]`)).toHaveLength(2)
  const otherTab = (x: number) =>
    rendersOf(() =>
      remote.edit({
        deck: crowdedDeck,
        edit: {
          once: `other-tab-${String(x)}`,
          author: { kind: "person", id: "other" },
          writes: [{ node: layers[7]!.id, prop: "box", value: box(x) }],
        },
      }),
    )
  expect(await otherTab(0)).toEqual({ NodeArt: 2 })
  expect(await otherTab(10)).toEqual({ NodeArt: 2 })

  const paper = host.querySelector<HTMLElement>("[data-slide-box]")!.parentElement!
  const scale = Number.parseFloat(paper.style.width) / doom.deckOf(crowded.doom).size.w
  const click = (type: string, buttons: number) =>
    host.querySelector("[data-canvas-stage]")!.dispatchEvent(
      new browser.MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        buttons,
        clientX: 1900 * scale,
        clientY: 100 * scale,
      }),
    )
  await rendersOf(() => click("pointerdown", 1))
  await rendersOf(() => click("pointerup", 0))
  expect(host.querySelectorAll("[data-selection-outline]")).toHaveLength(1)
  expect(await rendersOf(() => press("ArrowRight"))).toEqual({ NodeArt: 2 })
  expect(await rendersOf(() => press("z", { code: "KeyZ", ctrlKey: true }))).toEqual({ NodeArt: 2 })
}, 60_000)

it.each([
  { product: "deck", presents: true },
  { product: "page", presents: false },
] as const)(
  "offers Present, notes and skip in a $product file: $presents",
  async ({ product, presents }) => {
    await act(async () => root?.unmount())
    browser.document.body.replaceChildren()
    const file = `${product}-presents`
    const { size } = productFormats[product][0]!
    const made = doom.doomFromTree({
      theme: testTheme,
      size,
      slides: [{ children: [shape(40)] }, { children: [shape(40)] }],
    })
    const { Editor } = await import("./editor")
    const show = async (start: ComponentProps<typeof Editor>["start"]) => {
      const remote = memoryDoomRemote(made.edit)
      expect((await remote.create({ deck: file })).ok).toBe(true)
      host = browser.document.createElement("div")
      browser.document.body.append(host)
      const shown = createRoot(host)
      root = shown
      await act(async () =>
        shown.render(
          <Editor id={file} open={{ remote, storage: memoryStorage() }} start={{ panel: "agent", ...start }} />,
        ),
      )
      await settle()
    }
    const menuWords = () =>
      [...browser.document.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent ?? "")
    const asks = async (key: string, options: KeyboardEventInit = {}) => {
      const event = new browser.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options })
      await act(async () => browser.dispatchEvent(event))
      await settle()
      return event.defaultPrevented
    }
    const showing = () => browser.document.querySelector("[data-present-show]") !== null

    await show({})
    expect(host.querySelectorAll("[data-slide-item]")).toHaveLength(2)
    expect(host.querySelector("[data-viewed-slide], [data-slide-wrapper]")).not.toBeNull()
    expect(host.querySelector("[data-present-split]") !== null).toBe(presents)
    expect(host.querySelector("[data-notes-bar]") !== null).toBe(presents)
    expect(host.textContent?.includes(airaStarters.deck.deck[2])).toBe(presents)
    for (const [key, options] of [
      ["F5", {}],
      ["F5", { shiftKey: true }],
      ["Enter", { ctrlKey: true }],
      ["Enter", { metaKey: true }],
    ] as const) {
      expect([key, options, await asks(key, options)]).toEqual([key, options, presents])
      expect(showing()).toBe(presents)
      await asks("Escape")
      expect(showing()).toBe(false)
    }
    await act(async () => {
      host
        .querySelector("[data-slide-item]")!
        .dispatchEvent(new browser.MouseEvent("contextmenu", { bubbles: true, cancelable: true }))
    })
    expect(menuWords().some((words) => words.includes(slideMenuCopy.duplicate))).toBe(true)
    expect(menuWords().includes(slideSkipCopy.skip)).toBe(presents)

    await act(async () => root?.unmount())
    browser.document.body.replaceChildren()
    await show({ grid: { menu: 0 } })
    expect(host.querySelectorAll("[data-grid-card]")).toHaveLength(2)
    expect(host.querySelector("[data-present-split]") !== null).toBe(presents)
    expect(menuWords()).toContain(slideListCopy[product].addAfterMenu)
    expect(menuWords().includes(slideSkipCopy.skip)).toBe(presents)
  },
  60_000,
)
