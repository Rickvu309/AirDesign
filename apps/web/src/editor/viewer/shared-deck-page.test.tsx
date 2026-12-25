import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { act } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterAll, expect, it, vi } from "vitest"
import { presentCopy } from "@/copy/present-copy"
import { slideViewCopy } from "@/copy/slide-view-copy"
import { sharedDeckCopy, sharedFileCopy } from "@/copy/shared-deck-copy"

const jsdom = "jsdom"
const { JSDOM } = await import(jsdom)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><html><body></body></html>", {
  pretendToBeVisual: true,
  url: "https://studio.example/s/deck",
}).window
window.Element.prototype.getAnimations = () => []
for (const name of ["window", "document", "HTMLElement", "Element", "Node", "MutationObserver", "DOMRect"])
  vi.stubGlobal(name, name === "window" ? window : Reflect.get(window, name))
for (const name of ["getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame"])
  vi.stubGlobal(name, Reflect.get(window, name).bind(window))
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
const { createRoot } = await import("react-dom/client")
const { SharedDeckPage } = await import("./shared-deck-page")

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

const view = doom.doomFromTree({
  theme: testTheme,
  slides: [
    { name: "One", children: [] },
    { name: "Two", children: [] },
  ],
}).doom
const key = (name: string) =>
  act(async () => {
    window.dispatchEvent(new window.KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }))
  })

async function shown(props: { view?: doom.Doom; line?: string; action?: React.ReactNode }) {
  const host = window.document.createElement("div")
  window.document.body.append(host)
  const root = createRoot(host)
  await act(async () =>
    root.render(<SharedDeckPage name="Board update" view={view} assetUrl={() => undefined} {...props} />),
  )
  return {
    host,
    position: () => host.querySelector("[data-shared-position]")?.textContent,
    close: async () => {
      await act(async () => root.unmount())
      host.remove()
    },
  }
}

it("steps past a shot that is only there for a material to show", async () => {
  const { doom: film } = doom.doomFromTree({
    theme: testTheme,
    slides: [
      { name: "One", children: [] },
      { name: "Shown", props: { skipped: true }, children: [] },
    ],
  })
  const page = await shown({ view: film })
  try {
    expect(page.position()).toBe(sharedDeckCopy.counter(1, 1))
  } finally {
    await page.close()
  }
})

it("shows the name, the line and the action, steps with the arrows and presents from that slide", async () => {
  const line = sharedFileCopy.deck.sharedToEdit("Ada Lindqvist")
  const page = await shown({ line, action: <a href="/sign-in">{sharedDeckCopy.signIn}</a> })
  try {
    expect(page.host.querySelector("h1")?.textContent).toBe("Board update")
    expect(page.host.querySelector("h1 + p")?.textContent).toBe(line)
    expect(page.host.querySelector("header a[href='/sign-in']")?.textContent).toBe(sharedDeckCopy.signIn)
    expect(page.position()).toBe(sharedDeckCopy.counter(1, 2))
    await key("ArrowRight")
    expect(page.position()).toBe(sharedDeckCopy.counter(2, 2))
    await key("ArrowRight")
    expect(page.position()).toBe(sharedDeckCopy.counter(2, 2))
    await act(async () => page.host.querySelector<HTMLElement>(`[aria-label="${presentCopy.previous}"]`)!.click())
    expect(page.position()).toBe(sharedDeckCopy.counter(1, 2))
    await act(async () => page.host.querySelector<HTMLElement>("[data-present-play]")!.click())
    expect(window.document.querySelector("[data-present-show]")).not.toBeNull()
    expect(page.host.querySelector("main")?.hasAttribute("inert")).toBe(true)
    await key("Escape")
    expect(window.document.querySelector("[data-present-show]")).toBeNull()
    await key(" ")
    expect(window.document.querySelector("[data-present-show]")).not.toBeNull()
  } finally {
    await page.close()
  }
})

it("steps through a page file for a guest, and offers no Present", async () => {
  const pages = doom.doomFromTree({
    theme: testTheme,
    size: { w: 1080, h: 1080, product: "page" },
    slides: [{ children: [] }, { children: [] }],
  }).doom
  const page = await shown({ view: pages })
  const showing = () => window.document.querySelector("[data-present-show]") !== null
  try {
    expect(page.host.querySelector("[data-present-play]")).toBeNull()
    await key("ArrowRight")
    expect(page.position()).toBe(sharedDeckCopy.counter(2, 2))
    await act(async () => page.host.querySelector<HTMLElement>('[role="img"]')!.click())
    expect(showing()).toBe(false)
    await key("Enter")
    await key(" ")
    expect(showing()).toBe(false)
    await act(async () =>
      page.host.querySelector<HTMLElement>(`[aria-label="${slideViewCopy.page.previousSlide}"]`)!.click(),
    )
    expect(page.position()).toBe(sharedDeckCopy.counter(1, 2))
  } finally {
    await page.close()
  }
})

it("shows no line and no action when none is given", async () => {
  const page = await shown({})
  try {
    expect(page.host.querySelector("h1 + p")).toBeNull()
    expect(page.host.querySelectorAll("header > *")).toHaveLength(1)
  } finally {
    await page.close()
  }
})

it("steps on an arrow pressed the moment the counter first shows", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", false)
  const host = window.document.createElement("div")
  window.document.body.append(host)
  const root = createRoot(host)
  const position = () => host.querySelector("[data-shared-position]")?.textContent
  const pressed = new Promise<void>((done) => {
    const watch = new window.MutationObserver(() => {
      if (position() !== sharedDeckCopy.counter(1, 2)) return
      watch.disconnect()
      window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }))
      done()
    })
    watch.observe(host, { childList: true, subtree: true, characterData: true })
  })
  try {
    root.render(<SharedDeckPage name="Board update" view={view} assetUrl={() => undefined} />)
    await pressed
    await vi.waitFor(() => expect(position()).toBe(sharedDeckCopy.counter(2, 2)))
  } finally {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
    await act(async () => root.unmount())
    host.remove()
  }
})

it.each([
  { file: "Story", size: { w: 1080, h: 1920, product: "page" }, room: "max(15rem, 100svh - 17rem)", share: "0.5625" },
  { file: "Square", size: { w: 1080, h: 1080, product: "page" }, room: "max(15rem, 100svh - 17rem)", share: "1" },
  { file: "A4", size: { w: 1414, h: 2000, product: "page" }, room: "max(15rem, 100svh - 17rem)", share: "0.707" },
  {
    file: "16:9 deck",
    size: { w: 1920, h: 1080, product: "deck" },
    room: "100svh - 17rem",
    share: "1.7777777777777777",
  },
] as const)("keeps a $file its own shape, whole in the window, a tall page never tiny", ({ size, room, share }) => {
  const file = doom.doomFromTree({ theme: testTheme, size, slides: [{ name: "One", children: [] }] }).doom
  const html = renderToStaticMarkup(<SharedDeckPage name="Launch" view={file} assetUrl={() => undefined} />)
  expect(html).toContain(`max-width:min(1120px, calc((${room}) * ${share}))`)
  expect(html).toContain(`aspect-ratio:${String(size.w)} / ${String(size.h)}`)
})
