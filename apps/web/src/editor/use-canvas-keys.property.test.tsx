import * as doom from "@airdesign/doom"
import fc from "fast-check"
import { act } from "react"
import type { Root } from "react-dom/client"
import { afterAll, beforeAll, expect, it, vi } from "vitest"
import type { EditorClient } from "./deck-session/index"
import { grow, landed, paint, spot } from "./testing/doom-fixtures"
import { useCanvasKeys } from "./grid/index"

let createRoot: typeof import("react-dom/client").createRoot
let close: () => void

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" })
  close = () => window.close()
  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    navigator: window.navigator,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    KeyboardEvent: window.KeyboardEvent,
    IS_REACT_ACT_ENVIRONMENT: true,
  }))
    vi.stubGlobal(key, value)
  createRoot = (await import("react-dom/client")).createRoot
})

afterAll(() => {
  close()
  vi.unstubAllGlobals()
})

const deck = grow([
  { type: "shape", name: "a", props: { box: spot(100, 100, 300, 200), fills: paint } },
  { type: "shape", name: "b", props: { box: spot(800, 500, 300, 200), fills: paint } },
])
const layers = [deck.ids.a!, deck.ids.b!]

const keys = {
  nudge: { key: "ArrowRight", code: "ArrowRight" },
  "nudge-far": { key: "ArrowDown", code: "ArrowDown", shiftKey: true },
  duplicate: { key: "d", code: "KeyD", ctrlKey: true },
  forward: { key: "]", code: "BracketRight", ctrlKey: true },
  "flip-horizontal": { key: "H", code: "KeyH", shiftKey: true },
} as const

const remote = fc.record({
  node: fc.constantFrom(...layers),
  w: fc.integer({ min: 20, max: 600 }),
  h: fc.integer({ min: 20, max: 400 }),
  rotation: fc.constantFrom(0, 15, 90),
})

function boxOf(view: doom.Doom, id: doom.NodeId) {
  return doom.propOf(view.nodes.get(id)!, "box")!
}

it("a key command keeps a size another tab gave a layer after the last paint", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.subarray(layers, { minLength: 1 }),
      remote,
      fc.constantFrom(...(Object.keys(keys) as (keyof typeof keys)[])),
      async (selected, change, command) => {
        const was = boxOf(deck.view, change.node)
        let live = landed(deck.view, [
          { node: change.node, prop: "box", value: { ...was, w: change.w, h: change.h, rotation: change.rotation } },
        ])
        const before = live
        let minted = 0
        const client = {
          view: () => live,
          mint: () => doom.nodeId(`k:${String(++minted)}`),
          push: (writes: readonly doom.Write[]) => {
            live = landed(live, writes)
            return { ok: true, once: "o", saved: Promise.resolve() }
          },
          undo: () => undefined,
          redo: () => undefined,
        } as unknown as EditorClient
        function Probe() {
          useCanvasKeys({
            client,
            view: deck.view,
            geometry: deck.geometry,
            measure: deck.measure,
            selection: { ids: selected, inside: null },
            slide: deck.slides[0]!,
            onSelection: () => undefined,
            onTool: () => undefined,
            onZoom: () => undefined,
            onSpace: () => undefined,
            cancelDrag: () => false,
            dragging: () => false,
            onHistory: () => undefined,
            onEditText: () => undefined,
            onActions: () => undefined,
            cropping: false,
            onCropEnd: () => undefined,
          })
          return null
        }
        const root: Root = createRoot(document.createElement("div"))
        try {
          await act(async () => root.render(<Probe />))
          await act(async () =>
            window.dispatchEvent(new KeyboardEvent("keydown", { ...keys[command], bubbles: true, cancelable: true })),
          )
          expect(live).not.toBe(before)
          const after = boxOf(live, change.node)
          const turned = command === "flip-horizontal" && selected.includes(change.node)
          expect({ w: after.w, h: after.h }).toEqual({ w: change.w, h: change.h })
          if (!turned) expect(after.rotation).toBe(change.rotation)
          if (command === "duplicate" && selected.includes(change.node)) {
            const copies = [...live.nodes.keys()].filter((id) => !before.nodes.has(id))
            expect(copies.map((id) => boxOf(live, id).w)).toContain(change.w)
          }
        } finally {
          await act(async () => root.unmount())
        }
      },
    ),
    { numRuns: 60 },
  )
})
