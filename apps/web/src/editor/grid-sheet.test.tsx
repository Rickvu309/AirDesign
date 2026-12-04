import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { act, createElement } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, expect, it, vi } from "vitest"
import { gridLayout, gridSpacing } from "@/editing/grid-layout"
import { gridBands, gridRanges } from "./grid-drop"
import { GridSheet } from "./grid-sheet"
import { landed, paint, spot } from "./testing/doom-fixtures"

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

function sheet(view: doom.Doom) {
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
  } as never)
}

async function show(view: doom.Doom) {
  await act(async () => {
    if (root === null) {
      const host = document.body.appendChild(document.createElement("div"))
      root = createRoot(host)
    }
    root.render(sheet(view))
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
