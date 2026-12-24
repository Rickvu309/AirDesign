import * as doom from "@airdesign/doom"
import { createDoomDeck, memoryDoomRemote, memoryStorage } from "@airdesign/live"
import { productFormats, style } from "@airdesign/taste"
import { act } from "react"
import type { Root } from "react-dom/client"
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest"
import { SlideNotes, type EditorClient } from "./deck-session/index"
import { Roomed, useCanvasRoom } from "./shell/index"

const { theme } = style("neutral")!
const canvas = { width: 862, height: 923 }
const toolbar = 83
let browser: Window & typeof globalThis
let root: Root | undefined
const resized = new Set<() => void>()

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: object) => { window: Window & typeof globalThis }
  }
  browser = new JSDOM("<!doctype html><html><body></body></html>", { pretendToBeVisual: true }).window
  Object.defineProperties(browser.HTMLElement.prototype, {
    clientWidth: { configurable: true, get: () => canvas.width },
    clientHeight: { configurable: true, get: () => canvas.height },
    offsetHeight: {
      configurable: true,
      get(this: HTMLElement) {
        const bar = this.querySelector<HTMLElement>("[data-notes-bar]") ?? this
        return Number.parseFloat(bar.style.height || "0") + (bar === this ? 0 : toolbar)
      },
    },
  })
  for (const [key, value] of Object.entries({
    window: browser,
    document: browser.document,
    HTMLElement: browser.HTMLElement,
    Element: browser.Element,
    Node: browser.Node,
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
    IS_REACT_ACT_ENVIRONMENT: true,
  }))
    vi.stubGlobal(key, value)
})

afterEach(() => {
  act(() => root?.unmount())
  root = undefined
})

afterAll(() => {
  vi.unstubAllGlobals()
  browser.close()
})

async function opened(size: doom.ProductSize) {
  const { edit } = doom.doomFromTree({ theme, size, slides: [{ children: [] }] })
  const answer = await createDoomDeck(memoryDoomRemote(edit), "notes", { client: "a", storage: memoryStorage() })
  if (!answer.ok) throw new Error(JSON.stringify(answer))
  const client = answer.deck as unknown as EditorClient
  const slide = doom.slidesOf(client.view())[0]!.id
  const { createRoot } = await import("react-dom/client")
  const heights: number[] = []
  function Canvas() {
    const room = useCanvasRoom()
    return (
      <div ref={room.onCanvas} data-editor-canvas>
        <Roomed canvas={room} zoom="fit" size={size}>
          {({ measured, scale }) => {
            if (measured.room !== null) heights.push(Math.round(size.h * scale))
            return null
          }}
        </Roomed>
        <div ref={room.onOverlay} data-canvas-overlay>
          <SlideNotes client={client} slide={slide} readOnly={false} width={400} />
        </div>
      </div>
    )
  }
  const host = browser.document.createElement("div")
  root = createRoot(host)
  act(() => root?.render(<Canvas />))
  const handle = host.querySelector<HTMLButtonElement>("button[aria-expanded]")!
  const toggle = () => {
    act(() => handle.click())
    act(() => resized.forEach((changed) => changed()))
  }
  return { heights: () => [...new Set(heights.splice(0))], handle, toggle }
}

it.each(productFormats.page)(
  "opens $name pages with the notes folded and the page at its fitted size",
  async (format) => {
    const page = await opened(format.size)
    const [first, ...jumps] = page.heights()
    expect(page.handle.ariaExpanded).toBe("false")
    expect(jumps).toEqual([])
    page.toggle()
    expect(page.handle.ariaExpanded).toBe("true")
    const [open] = page.heights()
    if (format.size.h > format.size.w) expect(open).toBeLessThan(first!)
    page.toggle()
    if (format.size.h > format.size.w) expect(page.heights()).toEqual([first])
  },
)

it.each(productFormats.deck)("opens $name slides with the notes showing", async ({ size }) => {
  const deck = await opened(size)
  expect(deck.handle.ariaExpanded).toBe("true")
})
