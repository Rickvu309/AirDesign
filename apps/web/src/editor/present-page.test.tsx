import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { act } from "react"
import { afterAll, beforeAll, expect, it, vi } from "vitest"
import { presentCopy } from "@/copy/present-copy"

let window: Window & typeof globalThis
let createRoot: typeof import("react-dom/client").createRoot
let page: typeof import("./present-page")
let answer: () => Promise<{ status: number; json: () => Promise<unknown> }>
const fetched: string[] = []

beforeAll(async () => {
  const module = "jsdom"
  const { JSDOM } = await import(module)
  window = new JSDOM("<!doctype html><html><body></body></html>", {
    pretendToBeVisual: true,
    url: "https://studio.example/p/AAAAAAAAAAAAAAAAAAAAAA",
  }).window
  window.Element.prototype.getAnimations = () => []
  for (const name of ["window", "document", "HTMLElement", "Element", "Node", "MutationObserver", "DOMRect"])
    vi.stubGlobal(name, name === "window" ? window : Reflect.get(window, name))
  for (const name of ["getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame"])
    vi.stubGlobal(name, Reflect.get(window, name).bind(window))
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  vi.stubGlobal("fetch", (path: string) => {
    fetched.push(path)
    return answer()
  })
  createRoot = (await import("react-dom/client")).createRoot
  page = await import("./present-page")
})

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

const token = "AAAAAAAAAAAAAAAAAAAAAA"
const fold = doom.foldToJson(
  doom.doomFromTree({
    theme: testTheme,
    slides: [
      { name: "One", children: [] },
      { name: "Two", children: [] },
    ],
  }).doom,
)
const settle = () => act(async () => await new Promise((done) => setTimeout(done, 0)))

async function shown() {
  const host = window.document.createElement("div")
  window.document.body.append(host)
  const root = createRoot(host)
  await act(async () => root.render(<page.PresentPage token={token} />))
  return {
    host,
    state: () => host.querySelector("[data-present-page]")?.getAttribute("data-present-page"),
    close: async () => {
      await act(async () => root.unmount())
      host.remove()
    },
  }
}

it("shows a dark page while the deck loads, then a plain line when the link is off", async () => {
  let reply: (value: { status: number; json: () => Promise<unknown> }) => void = () => undefined
  answer = () => new Promise((done) => (reply = done))
  const view = await shown()
  try {
    expect(view.state()).toBe("loading")
    expect(fetched.at(-1)).toBe(`/decks/present/fold?token=${token}`)
    await act(async () => reply({ status: 404, json: async () => ({ ok: false, refusal: "missing" }) }))
    await settle()
    expect(view.state()).toBe("missing")
    expect(view.host.textContent).toBe(presentCopy.missing)
  } finally {
    await view.close()
  }
})

it("stages the first slide with the deck name and plays, then returns to the stage to play again", async () => {
  answer = async () => ({ status: 200, json: async () => ({ ok: true, name: "Board update", rev: 3, fold }) })
  const view = await shown()
  try {
    await settle()
    expect(view.state()).toBe("stage")
    expect(window.document.title).toBe("Board update")
    expect(view.host.textContent).toContain("Board update")
    expect(view.host.textContent).toContain(presentCopy.slides(2))
    const play = view.host.querySelector<HTMLElement>("[data-present-play]")!
    expect(play.textContent).toBe(presentCopy.play)
    await act(async () => play.click())
    expect(window.document.querySelector("[data-present-show]")).not.toBeNull()
    expect(view.host.querySelector("main")?.hasAttribute("inert")).toBe(true)
    await act(async () => {
      window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }))
    })
    expect(window.document.querySelector("[data-present-show]")).toBeNull()
    expect(view.state()).toBe("stage")
    expect(view.host.querySelector("[data-present-play]")?.textContent).toBe(presentCopy.playAgain)
    await act(async () => {
      window.dispatchEvent(new window.KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true }))
    })
    expect(window.document.querySelector("[data-present-show]")).not.toBeNull()
  } finally {
    await view.close()
  }
})
