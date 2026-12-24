import { doomFromTree } from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { memoryDoomRemote } from "@airdesign/live"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { DeckView } from "./deck-view"

const id = "trips"
const grown = doomFromTree({
  theme: testTheme,
  slides: [
    {
      children: [
        {
          type: "shape",
          name: "Growth",
          props: {
            box: { x: 0, y: 0, w: 500, h: 300, rotation: 0, flipH: false, flipV: false },
            geometry: { kind: "preset", name: "rect" },
            fills: [{ kind: "solid", color: { var: "accent1" } }],
          },
        },
      ],
    },
    { children: [] },
  ],
})

let host: HTMLDivElement
let root: Root
let browser: Window & typeof globalThis

beforeEach(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  browser = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" }).window
  Object.defineProperties(browser.HTMLElement.prototype, { clientWidth: { value: 300 }, clientHeight: { value: 250 } })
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
    requestAnimationFrame() {},
    cancelAnimationFrame() {},
  }))
    vi.stubGlobal(key, value)
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  browser.close()
  vi.unstubAllGlobals()
})

function find(selector: string): HTMLElement {
  const element = host.querySelector<HTMLElement>(selector)
  if (element === null) throw new Error(`Missing ${selector}`)
  return element
}

const key = async (name: string) =>
  act(async () => find("main").dispatchEvent(new browser.KeyboardEvent("keydown", { key: name, bubbles: true })))

it("tells the server the slide and layers selected in the view, and clears them with the selection", async () => {
  const remote = memoryDoomRemote(grown.edit)
  expect((await remote.create({ deck: id })).ok).toBe(true)
  const waits: { readonly selection: unknown; readonly signal: AbortSignal | undefined }[] = []
  const watched: typeof remote = {
    ...remote,
    since: async (body, signal) => {
      if (body.wait === true) waits.push({ selection: body.selection, signal })
      return remote.since(body, signal)
    },
  }
  const held = () => waits.filter(({ signal }) => signal?.aborted === false).map(({ selection }) => selection)
  const closing = new AbortController()
  const shell = { fitHeight: () => undefined, tellModel: () => undefined, closed: closing.signal }
  await act(async () => root.render(<DeckView shown={{ deck: id }} remote={watched} shell={shell} />))
  const [first, second] = grown.slides
  const holds = async (selection: object) => vi.waitFor(() => expect(held()).toEqual([selection]))
  await holds({ slide: first, ids: [] })
  await act(async () => find("[data-view-slide] [data-node]").click())
  const growth = find("[data-view-selected]").dataset.viewSelected
  await holds({ slide: first, ids: [growth] })
  const asked = waits.length
  await act(async () => root.render(<DeckView shown={{ deck: id }} remote={watched} shell={{ ...shell }} />))
  expect(waits).toHaveLength(asked)
  await key("Escape")
  await holds({ slide: first, ids: [] })
  await key("ArrowRight")
  await holds({ slide: second, ids: [] })
  await act(async () => closing.abort())
  expect(held()).toEqual([])
})
