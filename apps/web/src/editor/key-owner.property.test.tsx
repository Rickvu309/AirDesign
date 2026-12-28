import * as doom from "@airdesign/doom"
import { act } from "react"
import type { Root } from "react-dom/client"
import { afterAll, beforeAll, expect, it, vi } from "vitest"
import { gestures, type Keys } from "@/lib/gestures"
import type { EditorClient } from "./deck-session/index"
import { grow, paint, spot } from "./testing/doom-fixtures"
import { useCanvasKeys } from "./grid/index"
import { useGridHistoryKeys } from "./grid/index"
import { useSlideStepKeys } from "./grid/index"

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
const layer = deck.ids.a!
const slides = [deck.slides[0]!, doom.nodeId("s:2"), doom.nodeId("s:3")]

const chords: readonly Keys[] = [
  ...new Map(gestures.flatMap((row): readonly Keys[] => row.keys).map((keys) => [JSON.stringify(keys), keys])).values(),
]

function eventOf(keys: Keys, composing: "no" | "composing" | "keycode-229"): KeyboardEventInit & { keyCode: number } {
  const key =
    "key" in keys
      ? keys.key
      : keys.code
          .replace(/^Key/, "")
          .replace(/^Digit/, "")
          .toLowerCase()
  return {
    key,
    code: "code" in keys ? keys.code : "",
    ctrlKey: keys.mod === true || keys.ctrl === true,
    metaKey: keys.meta === true,
    altKey: keys.alt === true,
    shiftKey: keys.shift === true,
    isComposing: composing === "composing",
    keyCode: composing === "keycode-229" ? 229 : 0,
    bubbles: true,
    cancelable: true,
  }
}

type Acted = { owner: string; what: string }

function mount(view: "slides" | "grid", selected: boolean, acted: Acted[]) {
  const act = (owner: string, what: string) => () => void acted.push({ owner, what })
  const client = {
    view: () => deck.view,
    mint: () => doom.nodeId(`k:${String(acted.length)}`),
    push: () => {
      acted.push({ owner: view === "grid" ? "grid" : "canvas", what: "push" })
      return { ok: true, once: "o", saved: Promise.resolve() }
    },
    undo: act(view === "grid" ? "grid" : "canvas", "undo"),
    redo: act(view === "grid" ? "grid" : "canvas", "redo"),
  } as unknown as EditorClient
  const gridClient = {
    ...client,
    undo: act("grid", "undo"),
    redo: act("grid", "redo"),
  } as unknown as EditorClient
  const canvasClient = {
    ...client,
    undo: act("canvas", "undo"),
    redo: act("canvas", "redo"),
  } as unknown as EditorClient
  function Canvas() {
    useCanvasKeys({
      client: canvasClient,
      view: deck.view,
      geometry: deck.geometry,
      measure: deck.measure,
      selection: { ids: selected ? [layer] : [], inside: null },
      slide: slides[0]!,
      onSelection: act("canvas", "selection"),
      onTool: act("canvas", "tool"),
      onZoom: act("canvas", "zoom"),
      onSpace: act("canvas", "space"),
      cancelDrag: () => false,
      dragging: () => false,
      onHistory: (kind) => client[kind](),
      onEditText: act("canvas", "edit-text"),
      onActions: act("canvas", "actions"),
      cropping: false,
      onCropEnd: act("canvas", "crop-end"),
    })
    return null
  }
  function Editor() {
    useGridHistoryKeys(view === "grid", gridClient)
    useSlideStepKeys({
      slides,
      current: slides[1],
      paused: view === "grid" || selected,
      onCurrent: act("slide-step", "current"),
    })
    return view === "slides" ? <Canvas /> : null
  }
  return Editor
}

const targets = {
  body: () => document.body,
  input: () => document.body.appendChild(document.createElement("input")),
  textarea: () => document.body.appendChild(document.createElement("textarea")),
  editable: () => {
    const host = document.body.appendChild(document.createElement("div"))
    host.contentEditable = "true"
    Object.defineProperty(host, "isContentEditable", { value: true })
    return host
  },
} as const

it("gives every key press at most one owner, and none while an IME composes or a field has focus", async () => {
  let cases = 0
  for (const view of ["slides", "grid"] as const)
    for (const selected of [false, true]) {
      const acted: Acted[] = []
      const Editor = mount(view, selected, acted)
      const root: Root = createRoot(document.createElement("div"))
      await act(async () => root.render(<Editor />))
      try {
        for (const keys of chords)
          for (const composing of ["no", "composing", "keycode-229"] as const)
            for (const [where, target] of Object.entries(targets)) {
              acted.length = 0
              const at = target()
              const event = new KeyboardEvent("keydown", eventOf(keys, composing))
              if (composing === "keycode-229") Object.defineProperty(event, "keyCode", { value: 229 })
              await act(async () => void at.dispatchEvent(event))
              if (at !== document.body) at.remove()
              const named = JSON.stringify({ view, selected, keys, composing, where, acted })
              const owners = new Set(acted.map((each) => each.owner))
              expect(owners.size, named).toBeLessThanOrEqual(1)
              if (composing !== "no" || where !== "body") {
                expect(acted, named).toEqual([])
                expect(event.defaultPrevented, named).toBe(false)
              }
              cases++
            }
      } finally {
        await act(async () => root.unmount())
      }
    }
  expect(cases).toBe(2 * 2 * chords.length * 3 * 4)
})
