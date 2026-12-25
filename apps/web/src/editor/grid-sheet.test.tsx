import fc from "fast-check"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { act, createElement } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, expect, it, vi } from "vitest"
import { gridLayout, gridSpacing } from "@/editing/grid-layout"
import { gridBands, gridRanges } from "./grid/index"
import { GridSheet } from "./grid/index"
import { landed, paint, spot } from "./testing/doom-fixtures"
import { openedAs } from "@/lib/testing/opened-as"

const solves = vi.hoisted(() => ({ count: 0 }))

vi.mock("@airdesign/doom", async (original) => {
  const real = await original<typeof doom>()
  return {
    ...real,
    resolveSlide: (...args: Parameters<typeof real.resolveSlide>) => {
      solves.count += 1
      return real.resolveSlide(...args)
    },
  }
})

let root: Root | null = null
const frames: FrameRequestCallback[] = []
let hidden = false

beforeAll(async () => {
  const jsdomName = "jsdom"
  const jsdom = (await import(jsdomName)) as {
    JSDOM: new (html: string, options?: { url?: string }) => { readonly window: Window & typeof globalThis }
  }
  const window = new jsdom.JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" }).window
  vi.stubGlobal("window", window)
  vi.stubGlobal("document", window.document)
  Object.defineProperty(window.document, "hidden", { get: () => hidden })
  vi.stubGlobal("HTMLElement", window.HTMLElement)
  vi.stubGlobal("Element", window.Element)
  vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => {
    frames.push(frame)
    return frames.length
  })
  vi.stubGlobal("cancelAnimationFrame", () => frames.splice(0))
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
})

afterEach(async () => {
  hidden = false
  await act(async () => {
    root?.unmount()
  })
  root = null
})

const names = ["a", "b", "c", "d", "e", "f"] as const

function deck(slides: readonly string[] = names) {
  const grown = doom.doomFromTree({
    theme: testTheme,
    slides: slides.map((name) => ({
      children: [{ type: "shape", name, props: { box: spot(10, 10, 200, 100), fills: paint } }],
    })),
  })
  return { view: grown.doom, ids: grown.ids }
}

type Extra = {
  readonly marquee?: unknown
  readonly scale?: number
  readonly current?: number
  readonly painted?: ReadonlySet<number>
}

function sheet(view: doom.Doom, extra: Extra = {}) {
  const { size } = doom.deckOf(view)
  const slide = { width: size.w, height: size.h }
  const layout = gridLayout(
    doom.slideGroups(view).map((group) => group.slides),
    slide,
  )
  return createElement(GridSheet, {
    bands: gridBands(layout),
    cards: layout.cards,
    groups: gridRanges(layout),
    view,
    count: layout.cards.length,
    placement: "above",
    painted: new Set(layout.cards.map((card) => card.index)),
    current: 0,
    selected: new Set<number>(),
    multiple: false,
    reachable: 0,
    assetUrl: () => undefined,
    held: new Set<number>(),
    still: true,
    shift: () => null,
    spacing: gridSpacing(slide),
    addBlocked: true,
    onAddGap: () => undefined,
    onAddGroup: () => undefined,
    liveSlide: null,
    live: () => null,
    carry: { over: () => ({ kind: "none" }), onCarry: () => undefined, edge: () => false, landed: () => undefined },
    taking: null,
    handoff: { current: null },
    onBlank: () => undefined,
    onMode: () => undefined,
    onRun: () => undefined,
    slidePoint: () => ({ x: 0, y: 0 }),
    grips: false,
    blocked: false,
    hover: null,
    gripFocus: null,
    onGrab: () => undefined,
    onMoveSlides: () => undefined,
    clearHover: () => undefined,
    onFocusGrip: () => undefined,
    dropBar: null,
    marquee: null,
    scale: 0.1,
    ...extra,
  } as never)
}

async function show(view: doom.Doom, extra: Extra = {}) {
  await act(async () => {
    if (root === null) {
      const host = document.body.appendChild(document.createElement("div"))
      root = createRoot(host)
    }
    root.render(openedAs("deck", sheet(view, extra)))
  })
}

const twelve = Array.from({ length: 12 }, (_, at) => `slide-${String(at + 1)}`)
const thumbs = () => [...document.querySelectorAll("[data-slide-thumb]")]
const numbersOf = (kept: (thumb: Element) => boolean) => thumbs().flatMap((thumb, at) => (kept(thumb) ? [at + 1] : []))
const drawn = () => numbersOf((thumb) => thumb.querySelector("[data-node]") !== null)
const grounds = () => numbersOf((thumb) => thumb.querySelector("[data-fonts-pending] [data-paint]") !== null)

async function nextTurn() {
  await act(async () => {
    if (!hidden) for (const frame of frames.splice(0)) frame(0)
    await new Promise((done) => setTimeout(done))
  })
}

it("answers with every slide's own background, then draws the slides outward from the current one", async () => {
  const { view } = deck(twelve)
  solves.count = 0
  await show(view, { current: 6 })
  expect({ solved: solves.count, drawn: drawn(), grounds: grounds().length }).toEqual({
    solved: 0,
    drawn: [],
    grounds: 12,
  })
  await nextTurn()
  expect(drawn()).toEqual([5, 6, 7, 8])
  await nextTurn()
  expect(drawn()).toEqual([3, 4, 5, 6, 7, 8, 9, 10])
  await nextTurn()
  expect({ solved: solves.count, drawn: drawn().length, grounds: grounds() }).toEqual({
    solved: 12,
    drawn: 12,
    grounds: [],
  })
  expect(frames).toEqual([])
})

it("keeps drawn slides drawn while the camera moves, and leaves slides out of view empty", async () => {
  const { view } = deck(twelve)
  await show(view)
  await nextTurn()
  expect(drawn()).toEqual([1, 2, 3, 4])
  await show(view, { painted: new Set([2, 3, 4, 5, 6, 7, 8, 9]) })
  expect(drawn()).toEqual([3, 4])
  expect(numbersOf((thumb) => thumb.childElementCount === 0)).toEqual([1, 2, 11, 12])
  await nextTurn()
  await nextTurn()
  expect(drawn()).toEqual([3, 4, 5, 6, 7, 8, 9, 10])
})

it("draws a few slides that come into view at once when nothing else is waiting", async () => {
  const { view } = deck(twelve)
  await show(view, { painted: new Set([0, 1, 2, 3]) })
  expect(drawn()).toEqual([1, 2, 3, 4])
  await show(view, { painted: new Set([2, 3, 4, 5]) })
  expect({ drawn: drawn(), frames: frames.length }).toEqual({ drawn: [3, 4, 5, 6], frames: 0 })
})

it("draws nothing more after Grid view closes midway", async () => {
  const { view } = deck(twelve)
  await show(view)
  await nextTurn()
  solves.count = 0
  await act(async () => root?.unmount())
  root = null
  expect(frames).toEqual([])
  expect(solves.count).toBe(0)
})

it("keeps drawing the waiting slides while drawn ones leave the view", async () => {
  const { view } = deck(twelve)
  await show(view)
  await nextTurn()
  for (const frame of frames.splice(0)) frame(0)
  await show(view, { painted: new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) })
  await act(async () => new Promise((done) => setTimeout(done)))
  expect(drawn()).toEqual([2, 3, 4, 5, 6, 7, 8])
})

it("draws every slide in a tab hidden midway, where no frame comes", async () => {
  const { view } = deck(twelve)
  await show(view)
  await nextTurn()
  expect(drawn()).toEqual([1, 2, 3, 4])
  hidden = true
  await act(async () => document.dispatchEvent(new window.Event("visibilitychange")))
  for (let turn = 0; turn < 3; turn += 1) await nextTurn()
  expect(drawn()).toHaveLength(12)
})

it("fills every slide in view, four a turn, through any deletes, returns, reorders, camera moves and hidden tabs", async () => {
  const at = fc.nat(15)
  const step = fc.oneof(
    fc.record({ kind: fc.constant("turn" as const) }),
    fc.record({ kind: fc.constant("tab" as const) }),
    fc.record({ kind: fc.constant("look" as const), from: at, to: at }),
    fc.record({ kind: fc.constant("delete" as const), slides: fc.uniqueArray(at, { maxLength: 8 }) }),
    fc.record({
      kind: fc.constant("place" as const),
      slides: fc.uniqueArray(at, { maxLength: 8 }),
      first: fc.boolean(),
    }),
  )
  await fc.assert(
    fc.asyncProperty(fc.array(step, { maxLength: 12 }), async (steps) => {
      let { view } = deck(Array.from({ length: 16 }, (_, name) => `slide-${String(name)}`))
      const slides = doom.slidesOf(view).map((slide) => slide.id)
      const group = doom.parentOf(view.nodes.get(slides[0]!))!.id
      let painted: ReadonlySet<number> = new Set(slides.keys())
      const drawnSlides = () => new Set(drawn().map((number) => doom.slidesOf(view)[number - 1]!.id))
      const seen = () => numbersOf((thumb) => thumb.childElementCount > 0)
      const near = () => [...doom.slidesOf(view).keys()].filter((index) => painted.has(index)).map((index) => index + 1)
      await show(view, { painted })
      for (const next of steps) {
        const before = drawnSlides()
        const unseen = hidden
        if (next.kind === "turn") await nextTurn()
        if (next.kind === "tab") {
          hidden = !hidden
          await act(async () => document.dispatchEvent(new window.Event("visibilitychange")))
        }
        if (next.kind === "look")
          painted = new Set([...slides.keys()].filter((index) => index >= next.from && index <= next.to))
        if (next.kind === "delete") {
          const showing = doom.slidesOf(view).map((slide) => slide.id)
          const named = showing.filter((id) => next.slides.some((slide) => slides[slide] === id))
          const gone = named.length === showing.length ? named.slice(1) : named
          view = landed(
            view,
            gone.map((node) => ({ node, prop: "parent", value: null })),
          )
        }
        if (next.kind === "place")
          for (const slide of next.slides) {
            const shown = doom.slidesOf(view).filter((each) => each.id !== slides[slide])
            const key = next.first
              ? doom.orderKeyBetween(null, doom.parentOf(shown[0])?.at ?? null)
              : doom.orderKeyBetween(doom.parentOf(shown.at(-1))?.at ?? null, null)
            view = landed(view, [{ node: slides[slide]!, prop: "parent", value: { id: group, at: key } }])
          }
        await show(view, { painted })
        expect(seen()).toEqual(near())
        const fresh = [...drawnSlides()].filter((slide) => !before.has(slide)).length
        expect(fresh).toBeLessThanOrEqual(unseen || hidden ? slides.length : 4)
      }
      for (let turn = 0; turn < 5; turn += 1) await nextTurn()
      expect(drawn()).toEqual(near())
      expect(frames).toEqual([])
      hidden = false
      await act(async () => root?.unmount())
      root = null
    }),
    { numRuns: 40 },
  )
}, 60_000)

it("solves each painted slide once, and an edit re-solves only the slide it touched", async () => {
  const { view, ids } = deck()
  solves.count = 0
  await show(view)
  await nextTurn()
  await nextTurn()
  expect(solves.count).toBe(names.length)
  solves.count = 0
  await show(landed(view, [{ node: ids.b!, prop: "box", value: spot(40, 40, 200, 100) }]))
  expect(solves.count).toBe(1)
})

it("draws the marquee over its slide-sheet box in the sheet's own units, so the camera that paints the sheet carries it", async () => {
  const { view } = deck()
  const corner = fc.record({ x: fc.integer({ min: -2000, max: 20000 }), y: fc.integer({ min: -2000, max: 9000 }) })
  await fc.assert(
    fc.asyncProperty(corner, corner, fc.constantFrom(0.02, 0.1, 0.5, 1, 3), async (start, end, scale) => {
      const box = {
        left: Math.min(start.x, end.x),
        top: Math.min(start.y, end.y),
        right: Math.max(start.x, end.x),
        bottom: Math.max(start.y, end.y),
      }
      await show(view, { marquee: box, scale })
      const drawn = document.querySelector<HTMLElement>("[data-grid-marquee]")!
      const [x = 0, y = 0] = (drawn.style.transform.match(/-?[\d.]+(?=px)/g) ?? []).map(Number)
      expect({ x, y, w: parseFloat(drawn.style.width), h: parseFloat(drawn.style.height) }).toEqual({
        x: box.left,
        y: box.top,
        w: box.right - box.left,
        h: box.bottom - box.top,
      })
    }),
    { numRuns: 40 },
  )
})
