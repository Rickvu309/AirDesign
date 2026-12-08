import { deckFormat } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { act } from "react"
import { afterAll, expect, it, vi } from "vitest"
import { presentCopy } from "@/copy/present-copy"

const reads = vi.hoisted(() => ({ count: 0 }))
vi.mock("@airdesign/doom", async (original) => {
  const real = await original<typeof doom>()
  return {
    ...real,
    readFold: (raw: unknown) => {
      reads.count += 1
      return real.readFold(raw)
    },
  }
})

let answer: () => Promise<{ status: number; json: () => Promise<unknown> }>
const fetched: string[] = []
const formats: (string | null)[] = []

const jsdom = "jsdom"
const { JSDOM } = await import(jsdom)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><html><body></body></html>", {
  pretendToBeVisual: true,
  url: "https://studio.example/p/AAAAAAAAAAAAAAAAAAAAAA",
}).window
window.Element.prototype.getAnimations = () => []
for (const name of ["window", "document", "HTMLElement", "Element", "Node", "MutationObserver", "DOMRect"])
  vi.stubGlobal(name, name === "window" ? window : Reflect.get(window, name))
for (const name of ["getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame"])
  vi.stubGlobal(name, Reflect.get(window, name).bind(window))
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
vi.stubGlobal("fetch", (path: string, init?: RequestInit) => {
  fetched.push(path)
  formats.push(new Headers(init?.headers).get("x-airdesign-format"))
  return answer()
})
const { createRoot } = await import("react-dom/client")
const page = await import("./present-page")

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
    expect(formats.at(-1)).toBe(String(deckFormat))
    await act(async () => reply({ status: 404, json: async () => ({ ok: false, refusal: "missing" }) }))
    await settle()
    expect(view.state()).toBe("missing")
    expect(view.host.textContent).toBe(presentCopy.missing)
  } finally {
    await view.close()
  }
})

const key = (name: string) =>
  act(async () => {
    window.dispatchEvent(new window.KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }))
  })
const said = () => window.document.querySelector("[data-present-show] [aria-live]")?.textContent

it("opens straight into the show at slide 1, keeps it on Esc and starts over after the end", async () => {
  answer = async () => ({ status: 200, json: async () => ({ ok: true, name: "Board update", rev: 3, fold }) })
  reads.count = 0
  const view = await shown()
  try {
    await settle()
    expect(view.state()).toBe("show")
    expect(reads.count).toBe(1)
    expect(window.document.title).toBe("Board update")
    expect(said()).toBe(presentCopy.position(1, 2))
    expect(window.document.querySelector(`[aria-label="${presentCopy.stop}"]`)).toBeNull()
    await key("ArrowRight")
    expect(said()).toBe(presentCopy.position(2, 2))
    await key("Escape")
    expect(said()).toBe(presentCopy.position(2, 2))
    await key("ArrowRight")
    const end = window.document.querySelector("[data-present-end]")
    expect(end?.textContent).toContain(presentCopy.restartHint)
    await act(async () => window.document.querySelector<HTMLElement>("[data-present-show]")!.click())
    expect(said()).toBe(presentCopy.position(1, 2))
  } finally {
    await view.close()
  }
})
