import { act, createElement } from "react"
import { afterAll, expect, it, vi } from "vitest"
import { openedAs } from "@/lib/testing/opened-as"

const search = vi.hoisted(() => ({ current: { state: "idle" } as unknown }))

vi.mock("./shell/logo-search", () => ({ useLogoSearch: () => search.current }))

const module = "jsdom"
const { JSDOM } = await import(module)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><html><body></body></html>", {
  pretendToBeVisual: true,
}).window
for (const [name, value] of Object.entries({
  window,
  document: window.document,
  HTMLElement: window.HTMLElement,
  HTMLInputElement: window.HTMLInputElement,
  Element: window.Element,
  Node: window.Node,
  MouseEvent: window.MouseEvent,
  MutationObserver: window.MutationObserver,
  requestAnimationFrame: window.requestAnimationFrame.bind(window),
  cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
  getComputedStyle: window.getComputedStyle.bind(window),
  IS_REACT_ACT_ENVIRONMENT: true,
}))
  vi.stubGlobal(name, value)
const { createRoot } = await import("react-dom/client")
const { ActionsPanel } = await import("./shell/index")
const { editorCopy, editorFileCopy } = await import("@/copy/editor-copy")

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

async function panelFor(words: string) {
  const host = window.document.createElement("div")
  window.document.body.append(host)
  const root = createRoot(host)
  const run = {
    icon: vi.fn(),
    picture: vi.fn(),
    exportAs: vi.fn(),
    stored: () => [
      { asset: "c".repeat(64), name: "Stripe", url: "blob:held" },
      { asset: "d".repeat(64), name: "Acme photo", url: "blob:photo" },
    ],
    reuse: vi.fn(),
  }
  const finish = vi.fn()
  const again = () => root.render(openedAs("deck", createElement(ActionsPanel, { run, finish, onFeedback: vi.fn() })))
  await act(async () => again())
  const input = host.querySelector("input")!
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set?.call(input, words)
    input.dispatchEvent(new window.Event("input", { bubbles: true }))
  })
  return { host, root, run, finish, input, again }
}

it("lists found logos and places the clicked one through the picture path", async () => {
  const file = new File(["<svg/>"], "Stripe.svg", { type: "image/svg+xml" })
  search.current = {
    state: "found",
    logos: [
      { id: "a".repeat(64), name: "Stripe", from: "logos", kind: "logo", file, url: "blob:stripe" },
      { id: "b".repeat(64), name: "Stripe", from: "simple-icons", kind: "mark", file, url: "blob:mark" },
    ],
  }
  const panel = await panelFor("stripe.com")
  try {
    const rows = [...panel.host.querySelectorAll<HTMLElement>("[data-logo-option]")]
    expect(rows.map((row) => row.textContent)).toEqual([
      `Stripe${editorFileCopy.deck.inFile}`,
      `Stripe${editorCopy.logoKinds.logo}`,
      `Stripe${editorCopy.logoKinds.mark}`,
    ])
    await act(async () => rows[1]!.dispatchEvent(new window.MouseEvent("click", { bubbles: true })))
    expect(panel.run.picture).toHaveBeenCalledWith(file, "Stripe")
    expect(panel.finish).toHaveBeenCalledTimes(1)
    await act(async () => rows[0]!.dispatchEvent(new window.MouseEvent("click", { bubbles: true })))
    expect(panel.run.reuse).toHaveBeenCalledWith("c".repeat(64), "Stripe")
    expect(panel.run.picture).toHaveBeenCalledTimes(1)
    expect(panel.finish).toHaveBeenCalledTimes(2)
  } finally {
    await act(async () => panel.root.unmount())
  }
})

it("holds a logo already in the deck until the found logos come, so no row moves under the pointer", async () => {
  search.current = { state: "waiting" }
  const panel = await panelFor("stripe")
  try {
    expect(panel.host.querySelectorAll("[data-logo-option]")).toHaveLength(0)
    const file = new File(["<svg/>"], "Stripe.svg", { type: "image/svg+xml" })
    search.current = {
      state: "found",
      logos: [{ id: "a".repeat(64), name: "Stripe", from: "logos", kind: "logo", file, url: "blob:stripe" }],
    }
    await act(async () => panel.again())
    const rows = [...panel.host.querySelectorAll<HTMLElement>("[data-logo-option]")]
    expect(rows.map((row) => row.getAttribute("data-logo-option"))).toEqual(["stored", "logos"])
  } finally {
    await act(async () => panel.root.unmount())
  }
})

it("says why no logo came back only when nothing else matches", async () => {
  search.current = { state: "offline" }
  const lonely = await panelFor("zqxvbrand-nonexistent.com")
  try {
    expect(lonely.host.querySelector("[data-logo-line]")?.textContent).toBe(editorCopy.logosOffline)
    expect(lonely.host.textContent).not.toContain(editorCopy.noActions)
  } finally {
    await act(async () => lonely.root.unmount())
  }
  search.current = { state: "none" }
  const busy = await panelFor("export")
  try {
    expect(busy.host.querySelector("[data-logo-line]")).toBeNull()
  } finally {
    await act(async () => busy.root.unmount())
  }
})

it("keeps Enter on the icon it highlighted when a logo arrives late", async () => {
  search.current = { state: "idle" }
  const host = window.document.createElement("div")
  window.document.body.append(host)
  const root = createRoot(host)
  const run = { icon: vi.fn(), picture: vi.fn(), exportAs: vi.fn(), stored: () => [], reuse: vi.fn() }
  const panel = () => createElement(ActionsPanel, { run, finish: vi.fn(), onFeedback: vi.fn() })
  await act(async () => root.render(openedAs("deck", panel())))
  await act(async () => {
    await import("@airdesign/catalog/icon-search")
  })
  const input = host.querySelector("input")!
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set?.call(input, "rocket")
    input.dispatchEvent(new window.Event("input", { bubbles: true }))
  })
  const highlighted = () => window.document.getElementById(input.getAttribute("aria-activedescendant") ?? "")
  try {
    expect(highlighted()?.getAttribute("data-icon")).toBe("lucide/rocket")
    const file = new File(["<svg/>"], "Rocket.svg", { type: "image/svg+xml" })
    search.current = {
      state: "found",
      logos: [{ id: "e".repeat(64), name: "Rocket", from: "logos", kind: "logo", file, url: "blob:rocket" }],
    }
    await act(async () => root.render(openedAs("deck", panel())))
    expect(host.querySelector("[data-logo-option]")).not.toBeNull()
    expect(highlighted()?.getAttribute("data-icon")).toBe("lucide/rocket")
    await act(async () => {
      input.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }))
    })
    expect(run.icon).toHaveBeenCalledWith("rocket")
    expect(run.picture).not.toHaveBeenCalled()
  } finally {
    await act(async () => root.unmount())
  }
})
