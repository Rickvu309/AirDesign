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

beforeAll(async () => {
  const jsdomName = "jsdom"
  const jsdom = (await import(jsdomName)) as {
    JSDOM: new (html: string, options?: { url?: string }) => { readonly window: Window & typeof globalThis }
  }
  const window = new jsdom.JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" }).window
  vi.stubGlobal("window", window)
  vi.stubGlobal("document", window.document)
  vi.stubGlobal("HTMLElement", window.HTMLElement)
  vi.stubGlobal("Element", window.Element)
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
})

afterEach(async () => {
  await act(async () => {
    root?.unmount()
  })
  root = null
})

const names = ["a", "b", "c", "d", "e", "f"] as const

function deck() {
  const grown = doom.doomFromTree({
    theme: testTheme,
    slides: names.map((name) => ({
      children: [{ type: "shape", name, props: { box: spot(10, 10, 200, 100), fills: paint } }],
    })),
  })
  return { view: grown.doom, ids: grown.ids }
}

function sheet(view: doom.Doom, extra: { readonly marquee?: unknown; readonly scale?: number } = {}) {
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

async function show(view: doom.Doom, extra: Parameters<typeof sheet>[1] = {}) {
  await act(async () => {
    if (root === null) {
      const host = document.body.appendChild(document.createElement("div"))
      root = createRoot(host)
    }
    root.render(openedAs("deck", sheet(view, extra)))
  })
}

it("solves each painted slide once, and an edit re-solves only the slide it touched", async () => {
  const { view, ids } = deck()
  solves.count = 0
  await show(view)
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
