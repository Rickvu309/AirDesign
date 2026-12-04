import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { act, useRef } from "react"
import type { Root } from "react-dom/client"
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest"

const motion = vi.hoisted(() => ({ reduced: false }))

vi.mock("@/editing/trace-spark", () => ({
  reducedMotion: () => ({ matches: motion.reduced }),
  playArrival: (layer: HTMLElement, element: HTMLElement) => {
    const trace = document.createElement("i")
    trace.dataset.trace = element.dataset.node
    layer.append(trace)
    return { stop: () => trace.remove(), ended: new Promise(() => undefined) }
  },
}))

let createRoot: typeof import("react-dom/client").createRoot
let useSlideArrival: typeof import("./use-slide-arrival").useSlideArrival
let close: () => void
let root: Root
let host: HTMLDivElement

const grown = doom.doomFromTree({ theme: testTheme, slides: [{ children: [{ type: "shape", name: "Title" }] }] })
const slide = grown.slides[0]!
const [title] = grown.doom.children.get(slide)!
const aira: doom.Author = { kind: "agent", id: "aira", run: "r1", name: "Aira" }
let once = 0

function landed(fold: doom.Doom, edit: Omit<doom.Edit, "once" | "rev">): doom.Doom {
  once += 1
  const next = doom.applyEdit(fold, { ...edit, once: `e${String(once)}`, rev: doom.rev(fold.rev + 1) })
  if (doom.isRefusal(next)) throw new Error(next.refused)
  return next
}

const grid = doom.nodeId("t:1")
const started = landed(grown.doom, {
  author: aira,
  phase: "start",
  writes: [{ node: title!, prop: "name", value: "T" }],
})
const withGrid = landed(started, {
  author: aira,
  writes: [
    { node: grid, prop: "type", value: "shape" },
    { node: grid, prop: "parent", value: { id: slide, at: doom.orderKeyBetween(null, null) } },
  ],
})
const undone = landed(withGrid, {
  author: { kind: "person", id: "quan" },
  writes: [{ node: grid, prop: "parent", value: null }],
})

function Painted({ view }: { readonly view: doom.Doom }) {
  const layer = useRef<HTMLDivElement>(null)
  useSlideArrival(layer, view, () => grown.doom.rev)
  return (
    <div>
      {[...(view.children.get(slide) ?? [])].map((id) => (
        <span key={id} data-node={id} />
      ))}
      <div ref={layer} data-glow />
    </div>
  )
}

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>")
  close = () => window.close()
  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  }))
    vi.stubGlobal(key, value)
  createRoot = (await import("react-dom/client")).createRoot
  useSlideArrival = (await import("./use-slide-arrival")).useSlideArrival
})

beforeEach(async () => {
  motion.reduced = false
  host?.remove()
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root.render(<Painted view={started} />))
})

afterAll(() => {
  close()
  vi.unstubAllGlobals()
})

const traces = () => [...host.querySelectorAll<HTMLElement>("[data-trace]")].map((each) => each.dataset.trace)

it("glows round the layer Aira made as it lands on the slide", async () => {
  await act(async () => root.render(<Painted view={withGrid} />))
  expect(traces()).toEqual([grid])
})

it("takes the glow away with the layer when Aira's run is undone", async () => {
  await act(async () => root.render(<Painted view={withGrid} />))
  await act(async () => root.render(<Painted view={undone} />))
  expect(traces()).toEqual([])
})

it("shows no glow when the person asks for reduced motion", async () => {
  motion.reduced = true
  await act(async () => root.render(<Painted view={withGrid} />))
  expect(traces()).toEqual([])
})
