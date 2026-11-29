import { doomFromTree } from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { memoryDoomRemote } from "@airdesign/live"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { ChatDeckView } from "./chat-deck-view"
import { connectChatHost, type ChatHost, type HostState } from "./chat-host"
import { DeckView, type Shell } from "./deck-view"

vi.mock("./chat-host", () => ({ connectChatHost: vi.fn(), parentLine: vi.fn() }))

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
    { children: [] },
  ],
})

let host: HTMLDivElement
let root: Root
let browser: Window & typeof globalThis
let reduced = false
const animate = vi.fn<(this: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) => void>()

beforeEach(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  browser = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" }).window
  Object.defineProperties(browser.HTMLElement.prototype, {
    clientWidth: { value: 300 },
    clientHeight: { value: 250 },
    scrollIntoView: { value: () => undefined },
    animate: { value: animate },
  })
  Object.defineProperty(browser, "matchMedia", {
    value: (query: string) => ({ matches: reduced && query.includes("reduce") }),
  })
  reduced = false
  animate.mockClear()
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
  })) {
    vi.stubGlobal(key, value)
  }
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  browser.close()
  vi.unstubAllGlobals()
})

function find<T extends Element>(selector: string): T {
  const element = host.querySelector<T>(selector)
  if (element === null) throw new Error(`Missing ${selector}`)
  return element
}

function button(name: string): HTMLButtonElement {
  const live = [...host.querySelectorAll<HTMLButtonElement>(`button[aria-label="${name}"]`)].find(
    (each) => each.closest("[inert]") === null,
  )
  if (live === undefined) throw new Error(`Missing button ${name}`)
  return live
}
const tile = (index: number) => find<HTMLButtonElement>(`[data-view-tile="${grown.slides[index]!}"]`)
const slide = () => find<HTMLElement>("[data-view-slide]")
const current = () => slide().getAttribute("data-view-slide")
const click = async (at: HTMLElement) => act(async () => at.click())
const key = async (name: string, isComposing = false) =>
  act(async () =>
    find("main").dispatchEvent(new browser.KeyboardEvent("keydown", { key: name, bubbles: true, isComposing })),
  )

async function open({ slide: named, ...shell }: Shell & { readonly slide?: string } = {}) {
  const remote = memoryDoomRemote(grown.edit)
  expect((await remote.create({ deck: id })).ok).toBe(true)
  const show = async (next: Shell) =>
    act(async () => root.render(<DeckView id={id} slide={named} remote={remote} shell={next} />))
  await show(shell)
  return show
}

const card: Shell = { fitHeight: () => undefined }

it("steps forward and back with the card's controls at 300 pixels", async () => {
  await open(card)
  expect(current()).toBe(grown.slides[0])
  expect(button("Previous slide").getAttribute("aria-disabled")).toBe("true")
  await click(button("Next slide"))
  expect(current()).toBe(grown.slides[1])
  expect(host.textContent).toContain("2 / 3")
  await click(button("Previous slide"))
  expect(current()).toBe(grown.slides[0])
})

it("offers fullscreen only when the host supports it", async () => {
  const requestDisplayMode = vi.fn<ChatHost["requestDisplayMode"]>()
  const show = await open({ ...card, requestDisplayMode })
  expect(host.querySelector('[aria-label="Fullscreen"]')).toBeNull()
  await show({ ...card, requestDisplayMode, canFullscreen: true })
  await click(button("Fullscreen"))
  expect(requestDisplayMode).toHaveBeenCalledExactlyOnceWith("fullscreen")
})

it("names the card's selected layer and clears it with the chip or Escape", async () => {
  const tellModel = vi.fn<NonNullable<Shell["tellModel"]>>()
  await open({ ...card, tellModel })
  expect(host.querySelector("[data-view-selection]")).toBeNull()
  await click(slide())
  expect(find("[data-view-selection]").textContent).toContain("Growth")
  await click(button("Clear selection"))
  expect(host.querySelector("[data-view-selection], [data-view-selected]")).toBeNull()
  expect(tellModel).toHaveBeenLastCalledWith(expect.objectContaining({ selected: [] }))
  await click(slide())
  await key("Escape")
  expect(host.querySelector("[data-view-selection], [data-view-selected]")).toBeNull()
})

it("opens the stage on a grid of every slide with the named slide current", async () => {
  await open({ displayMode: "fullscreen" })
  expect(host.querySelector("[data-deck-view-look]")?.getAttribute("data-deck-view-look")).toBe("grid")
  expect(host.querySelectorAll("[data-view-tile]")).toHaveLength(3)
  expect(host.querySelector("[data-view-slide]")).toBeNull()
  expect(tile(0).getAttribute("aria-current")).toBe("true")
  expect(button("Grid view").getAttribute("aria-pressed")).toBe("true")
})

it("steps the current slide with arrows, Home and End in both looks", async () => {
  await open()
  find<HTMLElement>("main").focus()
  await key("ArrowRight")
  expect(tile(1).getAttribute("aria-current")).toBe("true")
  await key("End")
  expect(tile(2).getAttribute("aria-current")).toBe("true")
  await click(button("Slides view"))
  expect(current()).toBe(grown.slides[2])
  await key("ArrowLeft")
  expect(current()).toBe(grown.slides[1])
  await key("Home")
  expect(current()).toBe(grown.slides[0])
  expect(animate).toHaveBeenCalledTimes(1)
})

it("opens the clicked tile and zooms its slide out of the tile", async () => {
  const tellModel = vi.fn<NonNullable<Shell["tellModel"]>>()
  await open({ tellModel, displayMode: "fullscreen" })
  const third = tile(2)
  await click(third)
  expect(current()).toBe(grown.slides[2])
  expect(button("Slides view").getAttribute("aria-pressed")).toBe("true")
  expect(tellModel).toHaveBeenLastCalledWith(expect.objectContaining({ slide: grown.slides[2], slideNumber: 3 }))
  expect(animate.mock.contexts.at(-1)).toBe(slide())
  expect(JSON.stringify(animate.mock.calls.at(-1)?.[0])).toContain("scale(")
})

it("opens the current tile with Enter from the stage", async () => {
  await open({ slide: grown.slides[1] })
  find<HTMLElement>("main").focus()
  await key("Enter")
  expect(current()).toBe(grown.slides[1])
})

it("fades instead of zooming when motion is reduced", async () => {
  reduced = true
  await open({ displayMode: "fullscreen" })
  await click(tile(1))
  expect(JSON.stringify(animate.mock.calls.at(-1)?.[0])).not.toContain("transform")
})

it("backs out with Escape: the pick, then the slide, then fullscreen", async () => {
  const requestDisplayMode = vi.fn<ChatHost["requestDisplayMode"]>()
  const tellModel = vi.fn<NonNullable<Shell["tellModel"]>>()
  await open({ requestDisplayMode, tellModel, canFullscreen: true, displayMode: "fullscreen" })
  await click(tile(0))
  await click(slide())
  expect(host.querySelector("[data-view-selected]")).not.toBeNull()
  expect(host.querySelector("[data-view-selection]")).toBeNull()
  await key("Escape", true)
  expect(host.querySelector("[data-view-selected]")).not.toBeNull()
  await key("Escape")
  expect(host.querySelector("[data-view-selected]")).toBeNull()
  expect(tellModel).toHaveBeenLastCalledWith(expect.objectContaining({ selected: [] }))
  expect(current()).toBe(grown.slides[0])
  await key("Escape")
  expect(host.querySelector("[data-view-slide]")).toBeNull()
  expect(tile(0).getAttribute("aria-current")).toBe("true")
  expect(animate.mock.contexts.at(-1)).toBe(tile(0).querySelector("[data-slide-card]"))
  expect(requestDisplayMode).not.toHaveBeenCalled()
  await key("Escape")
  expect(requestDisplayMode).toHaveBeenCalledExactlyOnceWith("inline")
})

it("resizes the grid's tiles through five zoom levels", async () => {
  await open()
  const width = () => tile(0).querySelector<HTMLElement>("[data-slide-card]")?.style.width
  expect(host.textContent).toContain("100%")
  expect(width()).toBe("268px")
  await click(button("Zoom out"))
  expect(host.textContent).toContain("75%")
  await click(button("Zoom out"))
  expect(host.textContent).toContain("50%")
  expect(width()).toBe("124px")
  expect(button("Zoom out").getAttribute("aria-disabled")).toBe("true")
  for (let step = 0; step < 4; step += 1) await click(button("Zoom in"))
  expect(host.textContent).toContain("200%")
  expect(button("Zoom in").getAttribute("aria-disabled")).toBe("true")
})

it("picks a slide from the island's previews in slide view", async () => {
  const tellModel = vi.fn<NonNullable<Shell["tellModel"]>>()
  await open({ tellModel, displayMode: "fullscreen" })
  await click(button("Slides view"))
  expect(host.querySelectorAll("[data-view-thumb]")).toHaveLength(3)
  await click(find<HTMLButtonElement>(`[data-view-thumb="${grown.slides[1]!}"]`))
  expect(current()).toBe(grown.slides[1])
  expect(find(`[data-view-thumb="${grown.slides[1]!}"]`).getAttribute("aria-current")).toBe("true")
  expect(tellModel).toHaveBeenLastCalledWith(expect.objectContaining({ slide: grown.slides[1], slideNumber: 2 }))
})

it("uses the host color scheme for its light and dark chrome tokens", async () => {
  const variables = { "--color-background-primary": "light-dark(white, black)" }
  let state: HostState = { shown: null, context: { theme: "light", styles: { variables } } }
  let changed = () => {}
  vi.mocked(connectChatHost).mockResolvedValue({
    callTool: async () => undefined,
    openLink() {},
    sizeTo() {},
    requestDisplayMode: async () => undefined,
    state: () => state,
    subscribe: (watcher) => {
      changed = watcher
      return () => {}
    },
    closed: new AbortController().signal,
  })
  await act(async () => root.render(<ChatDeckView />))
  const { style } = document.documentElement
  expect(style.colorScheme).toBe("light")
  expect(style.getPropertyValue("--color-background-primary")).toBe(variables["--color-background-primary"])
  state = { ...state, context: { ...state.context, theme: "dark" } }
  await act(async () => changed())
  expect(style.colorScheme).toBe("dark")
  expect(style.getPropertyValue("--color-background-primary")).toBe(variables["--color-background-primary"])
})
