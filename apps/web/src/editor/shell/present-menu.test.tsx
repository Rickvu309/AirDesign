import { presentRoutes, shareRoutes } from "@airdesign/catalog"
import { act } from "react"
import { afterAll, expect, it, vi } from "vitest"
import { presentCopy } from "@/copy/present-copy"

type Asked = { readonly path: string; readonly body: Record<string, unknown> }
let asked: Asked[] = []
let answers: Record<string, unknown> = {}

const jsdom = "jsdom"
const { JSDOM } = await import(jsdom)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><html><body></body></html>", {
  pretendToBeVisual: true,
  url: "https://studio.example/s/deck-1",
}).window
window.Element.prototype.getAnimations = () => []
for (const name of ["window", "document", "HTMLElement", "Element", "Node", "MutationObserver", "DOMRect"])
  vi.stubGlobal(name, name === "window" ? window : Reflect.get(window, name))
for (const name of ["getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame"])
  vi.stubGlobal(name, Reflect.get(window, name).bind(window))
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
const written: string[] = []
Object.defineProperty(window.navigator, "clipboard", {
  value: { writeText: async (text: string) => void written.push(text) },
})
vi.stubGlobal("navigator", window.navigator)
vi.stubGlobal("fetch", async (path: string, init: { body: string }) => {
  asked.push({ path, body: JSON.parse(init.body) as Record<string, unknown> })
  return { status: 200, json: async () => answers[path] }
})
const { createRoot } = await import("react-dom/client")
const menu = await import("./present-menu")

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

const people = (role: string, present?: string | null) => ({
  ok: true,
  deck: "deck-1",
  role,
  link: { access: "restricted", role: "can-view" },
  people: [],
  ...(present === undefined ? {} : { present }),
})
const token = "A".repeat(21) + "B"

async function opened(role: string, present?: string | null) {
  asked = []
  answers = { [shareRoutes.people.path]: people(role, present) }
  const host = window.document.createElement("div")
  window.document.body.append(host)
  const root = createRoot(host)
  const started: number[] = []
  await act(async () => root.render(<menu.PresentSplit deck="deck-1" at={2} start={(from) => started.push(from)} />))
  await act(async () => (host.querySelector("[data-present-options]") as HTMLElement).click())
  await act(async () => await new Promise((done) => setTimeout(done, 0)))
  const items = () => [...window.document.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent ?? "")
  const item = (text: string) =>
    [...window.document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((each) =>
      (each.textContent ?? "").includes(text),
    )!
  const close = async () => {
    await act(async () => root.unmount())
    host.remove()
  }
  return { host, items, item, started, close }
}

it("offers the owner a present link and no way to turn off a link that is not on", async () => {
  const shown = await opened("owner", null)
  try {
    expect(shown.items()).toEqual([
      expect.stringContaining(presentCopy.fromStart),
      expect.stringContaining(presentCopy.fromHere),
      expect.stringContaining(presentCopy.copyLink),
    ])
    expect(shown.items()[2]).toContain(presentCopy.copyHint)
  } finally {
    await shown.close()
  }
})

it("copies by minting the link, says Copied in place, then offers to turn it off", async () => {
  const shown = await opened("owner", null)
  try {
    answers[presentRoutes.link.path] = { ok: true, deck: "deck-1", token }
    await act(async () => shown.item(presentCopy.copyLink).click())
    await act(async () => await new Promise((done) => setTimeout(done, 0)))
    expect(asked.at(-1)).toEqual({ path: presentRoutes.link.path, body: { deck: "deck-1", on: true } })
    expect(shown.items()).toEqual(
      expect.arrayContaining([expect.stringContaining(presentCopy.copied), presentCopy.linkOff]),
    )
    answers[presentRoutes.link.path] = { ok: true, deck: "deck-1", token: null }
    await act(async () => shown.item(presentCopy.linkOff).click())
    await act(async () => await new Promise((done) => setTimeout(done, 0)))
    expect(asked.at(-1)).toEqual({ path: presentRoutes.link.path, body: { deck: "deck-1", on: false } })
  } finally {
    await shown.close()
  }
})

it("copies the link the server holds now, not the one it had when the menu first opened", async () => {
  const shown = await opened("owner", token)
  try {
    const fresh = "C".repeat(22)
    answers[presentRoutes.link.path] = { ok: true, deck: "deck-1", token: fresh }
    await act(async () => shown.item(presentCopy.copyLink).click())
    await act(async () => await new Promise((done) => setTimeout(done, 0)))
    expect(asked.at(-1)).toEqual({ path: presentRoutes.link.path, body: { deck: "deck-1", on: true } })
    expect(written.at(-1)).toBe(`https://studio.example/p/${fresh}`)
  } finally {
    await shown.close()
  }
})

it("reads the link state again each time the menu opens", async () => {
  const shown = await opened("owner", token)
  try {
    expect(shown.items()).toContain(presentCopy.linkOff)
    await act(async () => window.document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape" })))
    answers[shareRoutes.people.path] = people("owner", null)
    await act(async () => (shown.host.querySelector("[data-present-options]") as HTMLElement).click())
    await act(async () => await new Promise((done) => setTimeout(done, 0)))
    expect(asked.filter((each) => each.path === shareRoutes.people.path)).toHaveLength(2)
    expect(shown.items()).not.toContain(presentCopy.linkOff)
  } finally {
    await shown.close()
  }
})

it("offers turning the link off only once it is on", async () => {
  const shown = await opened("owner", token)
  try {
    expect(shown.items()).toContain(presentCopy.linkOff)
  } finally {
    await shown.close()
  }
})

it("shows editors and viewers how to present but no present link", async () => {
  for (const role of ["can-edit", "can-view"]) {
    const shown = await opened(role)
    try {
      expect(shown.items()).toHaveLength(2)
      expect(shown.items().join(" ")).not.toContain(presentCopy.copyLink)
    } finally {
      await shown.close()
    }
  }
})

it("presents from the start or from this slide", async () => {
  const shown = await opened("can-view")
  try {
    await act(async () => shown.item(presentCopy.fromStart).click())
    expect(shown.started).toEqual([0])
    await act(async () => (shown.host.querySelector("[data-present-button]") as HTMLElement).click())
    expect(shown.started).toEqual([0, 2])
  } finally {
    await shown.close()
  }
})
