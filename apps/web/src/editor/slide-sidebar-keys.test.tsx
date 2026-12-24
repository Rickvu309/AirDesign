import { act } from "react"
import { afterAll, expect, it, vi } from "vitest"
import { nodeId } from "@airdesign/doom"
import type { SlideStrip } from "./slide-list/index"
import { stillDeck } from "./testing/doom-fixtures"
import { openedAs } from "@/lib/testing/opened-as"

const module = "jsdom"
const { JSDOM } = await import(module)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><html><body><div></div></body></html>").window
for (const [name, value] of Object.entries({
  window,
  document: window.document,
  navigator: window.navigator,
  HTMLElement: window.HTMLElement,
  Element: window.Element,
  Node: window.Node,
  IS_REACT_ACT_ENVIRONMENT: true,
}))
  vi.stubGlobal(name, value)

const { createRoot } = await import("react-dom/client")
const { SlideSidebar } = await import("./slide-list/index")

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

const strip: SlideStrip = {
  count: 3,
  slideIds: [nodeId("n:1"), nodeId("n:2"), nodeId("n:3")],
  current: 1,
  onSelect: () => undefined,
  size: { w: 1920, h: 1080 },
  live: stillDeck,
  thumb: () => null,
}

it("says nothing about a move when the slide list cannot move slides", async () => {
  const root = createRoot(window.document.querySelector("div")!)
  await act(async () => root.render(openedAs("deck", <SlideSidebar title="Deck" strip={strip} />)))
  const slide = window.document.querySelector<HTMLElement>('[data-slide-entry="2"]')!
  slide.focus()
  for (const code of ["BracketLeft", "BracketRight"])
    await act(async () => {
      slide.dispatchEvent(
        new window.KeyboardEvent("keydown", {
          key: code === "BracketLeft" ? "[" : "]",
          code,
          ctrlKey: true,
          metaKey: true,
          bubbles: true,
        }),
      )
    })
  expect(window.document.querySelector('[role="status"]')?.textContent ?? "").toBe("")
  await act(async () => root.unmount())
})
