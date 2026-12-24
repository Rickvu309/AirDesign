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
const frame = vi.fn<(paint: FrameRequestCallback) => number>((paint) => {
  paint(performance.now() + 1000)
  return 0
})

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
    setPointerCapture: { value: () => undefined },
  })
  Object.defineProperty(browser, "matchMedia", {
    value: (query: string) => ({
      matches: reduced && query.includes("reduce"),
      addEventListener() {},
      removeEventListener() {},
    }),
  })
  reduced = false
  animate.mockClear()
  frame.mockClear()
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
    requestAnimationFrame: frame,
    cancelAnimationFrame: () => undefined,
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
  const shown = named === undefined ? { deck: id } : { deck: id, slide: named }
  const show = async (next: Shell) =>
    act(async () => root.render(<DeckView shown={shown} remote={remote} shell={next} />))
  await show(shell)
  return show
}

const card: Shell = { fitHeight: () => undefined }

it("offers a retry when the deck cannot be reached, and opens the deck on retry", async () => {
  const remote = memoryDoomRemote(grown.edit)
  expect((await remote.create({ deck: id })).ok).toBe(true)
  let reachable = false
  const flaky: typeof remote = {
    ...remote,
    open: async (body) => {
      if (!reachable) throw new TypeError("AirDesign did not answer: 503")
      return remote.open(body)
    },
  }
  await act(async () => root.render(<DeckView shown={{ deck: id }} remote={flaky} shell={card} />))
  expect(find("h1").textContent).toBe("Unable to open this deck")
  expect(host.querySelector('[aria-busy="true"]')).toBeNull()
  reachable = true
  const retry = [...host.querySelectorAll("button")].find((each) => each.textContent === "Try again")
  if (retry === undefined) throw new Error("Missing button Try again")
  await click(retry)
  expect(current()).toBe(grown.slides[0])
})

const newer = { ok: false, refusal: "newer" } as const

it.each([
  ["card", card],
  ["stage", {}],
] as const)("keeps the %s's last picture and says it is out of date once newer code answers", async (_, look) => {
  const openLink = vi.fn<NonNullable<Shell["openLink"]>>()
  const shared = memoryDoomRemote(grown.edit)
  expect((await shared.create({ deck: id })).ok).toBe(true)
  let deployed = false
  const remote: typeof shared = {
    ...shared,
    since: async (body, signal) => {
      const answer = await shared.since(body, signal)
      return deployed ? newer : answer
    },
  }
  await act(async () => root.render(<DeckView shown={{ deck: id }} remote={remote} shell={{ ...look, openLink }} />))
  expect(host.querySelector("[data-view-outdated]")).toBeNull()
  deployed = true
  await act(async () => {
    await shared.edit({
      deck: id,
      edit: {
        once: "elsewhere",
        author: { kind: "person", id: "other" },
        writes: [{ node: grown.slides[0]!, prop: "name", value: "Moved" }],
      },
    })
  })
  await vi.waitFor(() => expect(find("[data-view-outdated]").textContent).toContain("This view is out of date"))
  expect(host.querySelector("[data-deck-view-ready]")).not.toBeNull()
  await click(find<HTMLAnchorElement>("[data-view-outdated] a"))
  expect(openLink).toHaveBeenCalledExactlyOnceWith(`http://localhost/s/${id}`)
})

it("offers the deck in AirDesign, not a retry, when newer code refuses to open it", async () => {
  const openLink = vi.fn<NonNullable<Shell["openLink"]>>()
  const remote = { ...memoryDoomRemote(grown.edit), open: async () => newer }
  await act(async () => root.render(<DeckView shown={{ deck: id }} remote={remote} shell={{ ...card, openLink }} />))
  expect(find("h1").textContent).toBe("This view is out of date")
  expect(host.querySelector("button")).toBeNull()
  await click(find<HTMLAnchorElement>("a"))
  expect(openLink).toHaveBeenCalledExactlyOnceWith(`http://localhost/s/${id}`)
})

it("shows the named slide again each time it is shown, after the person moved away", async () => {
  const remote = memoryDoomRemote(grown.edit)
  expect((await remote.create({ deck: id })).ok).toBe(true)
  const showSecond = async () =>
    act(async () =>
      root.render(<DeckView shown={{ deck: id, slide: grown.slides[1]! }} remote={remote} shell={card} />),
    )
  await showSecond()
  expect(current()).toBe(grown.slides[1])
  await click(button("Next slide"))
  expect(current()).toBe(grown.slides[2])
  await showSecond()
  expect(current()).toBe(grown.slides[1])
})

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
  await open({ slide: grown.slides[1]! })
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
  expect(animate.mock.contexts.at(-1)).toBe(tile(0).nextElementSibling)
  expect(requestDisplayMode).not.toHaveBeenCalled()
  await key("Escape")
  expect(requestDisplayMode).toHaveBeenCalledExactlyOnceWith("inline")
})

const board = () => find<HTMLElement>("[data-deck-canvas]")
const world = () => find<HTMLElement>("[data-deck-world]")
const level = () => find<HTMLElement>("[data-zoom-level]").textContent
function camera() {
  const match = /translate\((-?[\d.e-]+)px, (-?[\d.e-]+)px\) scale\(([\d.e-]+)\)/.exec(world().style.transform)
  if (match === null) throw new Error(`No camera in ${world().style.transform}`)
  return { x: Number(match[1]), y: Number(match[2]), scale: Number(match[3]) }
}
const wheel = async (init: WheelEventInit) =>
  act(async () => board().dispatchEvent(new browser.WheelEvent("wheel", { bubbles: true, cancelable: true, ...init })))
const pointer = async (type: string, at: HTMLElement, x: number, y: number) =>
  act(async () =>
    at.dispatchEvent(
      new browser.PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        pointerId: 1,
        isPrimary: true,
        pointerType: "mouse",
        button: 0,
        clientX: x,
        clientY: y,
      }),
    ),
  )
function shownBox(index: number) {
  const card = tile(index).parentElement!
  const { x, y, scale } = camera()
  const left = x + Number.parseFloat(card.style.left) * scale
  const top = y + Number.parseFloat(card.style.top) * scale
  return { left, top, right: left + Number.parseFloat(card.style.width) * scale }
}

it("pans the canvas with the wheel and zooms at the pointer with Ctrl and the wheel", async () => {
  await open({ displayMode: "fullscreen" })
  const fitted = camera()
  const percent = level()
  expect(percent).toBe(`${String(Math.round(fitted.scale * 100))}%`)
  await wheel({ deltaX: 30, deltaY: 100 })
  expect(camera().x).toBeCloseTo(fitted.x - 30)
  expect(camera().y).toBeCloseTo(fitted.y - 100)
  expect(camera().scale).toBe(fitted.scale)
  await wheel({ deltaY: 40, shiftKey: true })
  expect(camera().x).toBeCloseTo(fitted.x - 70)
  const before = camera()
  const anchor = { x: 120, y: 90 }
  const under = { x: (anchor.x - before.x) / before.scale, y: (anchor.y - before.y) / before.scale }
  await wheel({ deltaY: -10, ctrlKey: true, clientX: anchor.x, clientY: anchor.y })
  const zoomed = camera()
  expect(zoomed.scale).toBeCloseTo(before.scale * Math.exp(0.1))
  expect(zoomed.x + under.x * zoomed.scale).toBeCloseTo(anchor.x)
  expect(zoomed.y + under.y * zoomed.scale).toBeCloseTo(anchor.y)
  expect(level()).toBe(`${String(Math.round(zoomed.scale * 100))}%`)
})

it("steps the zoom with the island and fits every slide from the level", async () => {
  await open({ displayMode: "fullscreen" })
  const fitted = camera()
  await click(button("Zoom in"))
  expect(camera().scale).toBeCloseTo(fitted.scale * 1.25)
  expect(frame).toHaveBeenCalled()
  await click(button("Zoom in"))
  await click(button("Zoom out"))
  expect(camera().scale).toBeCloseTo(fitted.scale * 1.25)
  expect(level()).toBe(`${String(Math.round(fitted.scale * 125))}%`)
  await click(find<HTMLElement>("[data-zoom-level]"))
  expect(camera()).toEqual(fitted)
  expect(level()).toBe(`${String(Math.round(fitted.scale * 100))}%`)
})

it("moves the camera without a glide when motion is reduced", async () => {
  reduced = true
  await open({ displayMode: "fullscreen" })
  const fitted = camera()
  await click(button("Zoom in"))
  expect(camera().scale).toBeCloseTo(fitted.scale * 1.25)
  expect(frame).not.toHaveBeenCalled()
})

it("pans on a drag that never opens a slide, and opens one on a click", async () => {
  await open({ displayMode: "fullscreen" })
  const fitted = camera()
  await pointer("pointerdown", tile(1), 100, 100)
  await pointer("pointermove", tile(1), 102, 101)
  expect(camera()).toEqual(fitted)
  await pointer("pointermove", tile(1), 140, 110)
  await pointer("pointerup", board(), 140, 110)
  await click(tile(1))
  expect(camera()).toEqual({ ...fitted, x: fitted.x + 40, y: fitted.y + 10 })
  expect(host.querySelector("[data-deck-view-look]")?.getAttribute("data-deck-view-look")).toBe("grid")
  await pointer("pointerdown", tile(1), 100, 100)
  await pointer("pointerup", tile(1), 100, 100)
  await click(tile(1))
  expect(current()).toBe(grown.slides[1])
  await key("Escape")
  expect(camera()).toEqual({ ...fitted, x: fitted.x + 40, y: fitted.y + 10 })
})

it("moves the current slide with the arrows and pans just enough to keep it in view", async () => {
  await open({ displayMode: "fullscreen" })
  for (let step = 0; step < 6; step += 1) await click(button("Zoom in"))
  find<HTMLElement>("main").focus()
  await key("ArrowRight")
  await key("ArrowRight")
  expect(tile(2).getAttribute("aria-current")).toBe("true")
  const box = shownBox(2)
  expect(box.left).toBeGreaterThanOrEqual(0)
  expect(box.right).toBeLessThanOrEqual(300)
  expect(box.top).toBeGreaterThanOrEqual(52)
  const kept = camera()
  await key("ArrowLeft")
  expect(tile(1).getAttribute("aria-current")).toBe("true")
  expect(shownBox(1).left).toBeGreaterThanOrEqual(0)
  expect(camera().scale).toBe(kept.scale)
  expect(animate).not.toHaveBeenCalled()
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
  const connection = vi.mocked(connectChatHost).mock.calls.at(-1)?.[1]
  expect(connection?.aborted).toBe(false)
  const { style } = document.documentElement
  expect(style.colorScheme).toBe("light")
  expect(style.getPropertyValue("--color-background-primary")).toBe(variables["--color-background-primary"])
  state = { ...state, context: { ...state.context, theme: "dark" } }
  await act(async () => changed())
  expect(style.colorScheme).toBe("dark")
  expect(style.getPropertyValue("--color-background-primary")).toBe(variables["--color-background-primary"])
  await act(async () => root.render(null))
  expect(connection?.aborted).toBe(true)
})
