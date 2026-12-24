import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterAll, expect, it, vi } from "vitest"
import { productCopy } from "@/copy/product-copy"
import { AiraStart } from "@/decks/aira-page"

vi.mock("@/daydream/dreamscape", () => {
  throw new Error("this part of the page did not load")
})

afterAll(() => vi.unstubAllGlobals())

it("asks what to make as before when the daydream does not load", async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM('<!doctype html><div id="page"></div>', { url: "http://localhost/aira" })
  Object.assign(window, {
    matchMedia: () => ({ matches: true, addEventListener: () => undefined, removeEventListener: () => undefined }),
  })
  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    requestAnimationFrame: (callback: FrameRequestCallback) => queueMicrotask(() => callback(0)),
    cancelAnimationFrame: () => undefined,
    IS_REACT_ACT_ENVIRONMENT: true,
  }))
    vi.stubGlobal(key, value)
  const page = window.document.querySelector("#page")!
  const root = createRoot(page)
  const described: string[] = []
  await act(async () => root.render(<AiraStart initial="Launch plan" onDescribe={(text) => described.push(text)} />))
  await act(async () => vi.dynamicImportSettled())
  expect(page.querySelector("h1")?.textContent).toBe(productCopy.storyHeadline)
  expect(page.querySelector("[data-daydream]")).toBeNull()
  await act(async () => page.querySelector<HTMLButtonElement>(`[aria-label="${productCopy.makeDeck}"]`)?.click())
  expect(described).toEqual(["Launch plan"])
  await act(async () => root.unmount())
  window.close()
})
