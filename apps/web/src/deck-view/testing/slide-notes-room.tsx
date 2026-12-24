import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { memoryDoomRemote } from "@airdesign/live"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterAll, afterEach, beforeEach, expect, vi } from "vitest"
import { DeckView, type Shell } from "../deck-view"

const page = await vi.hoisted(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" })
  Object.defineProperties(window.HTMLElement.prototype, {
    clientWidth: { value: 300 },
    clientHeight: { value: 250 },
    scrollIntoView: { value: () => undefined },
  })
  Object.defineProperty(window.Element.prototype, "animate", {
    value: () => ({ finished: new Promise(() => undefined), cancel: () => undefined }),
  })
  window.matchMedia = () =>
    ({ matches: false, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList
  for (const [key, value] of Object.entries({
    window,
    location: window.location,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLInputElement: window.HTMLInputElement,
    Element: window.Element,
    Node: window.Node,
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    IS_REACT_ACT_ENVIRONMENT: true,
    requestAnimationFrame: (): number => 0,
    cancelAnimationFrame: (): void => undefined,
  }))
    vi.stubGlobal(key, value)
  return window
})

export const browser = page

export const id = "trips"
export const grown = doom.doomFromTree({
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
    {
      children: [
        {
          type: "shape",
          name: "Costs",
          props: {
            box: { x: 0, y: 0, w: 500, h: 300, rotation: 0, flipH: false, flipV: false },
            geometry: { kind: "preset", name: "rect" },
            fills: [{ kind: "solid", color: { var: "accent2" } }],
          },
        },
      ],
    },
  ],
})

export let host: HTMLDivElement
let root: Root

beforeEach(() => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

afterAll(() => {
  browser.close()
  vi.unstubAllGlobals()
})

export const buttons = () =>
  [...host.querySelectorAll<HTMLButtonElement>("button")].filter((each) => each.closest("[inert]") === null)
export const labelOf = (each: HTMLElement) => each.getAttribute("aria-label") ?? each.textContent
export const has = (name: string) => buttons().some((each) => labelOf(each) === name)
export function button(name: string): HTMLButtonElement {
  const found = buttons().find((each) => labelOf(each) === name)
  if (found === undefined) throw new Error(`Missing button ${name} in ${buttons().map(labelOf).join(" | ")}`)
  return found
}
export function words(): HTMLInputElement {
  const input = host.querySelector<HTMLInputElement>("[data-slide-notes] input")
  if (input === null) throw new Error("Missing the note's words")
  return input
}
export const current = () => host.querySelector("[data-view-slide]")?.getAttribute("data-view-slide")
export const click = async (at: HTMLElement) => act(async () => at.click())
export const pickLayer = async () => click(host.querySelector<HTMLElement>("[data-view-slide]")!)
export const write = async (text: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(browser.HTMLInputElement.prototype, "value")?.set?.call(words(), text)
    words().dispatchEvent(new browser.Event("input", { bubbles: true }))
  })
export const press = async (key: string) =>
  act(async () => words().dispatchEvent(new browser.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })))

export const panel: Shell = { fitHeight: () => undefined, displayMode: "fullscreen" }

export async function open(shell: Shell) {
  const remote = memoryDoomRemote(grown.edit)
  expect((await remote.create({ deck: id })).ok).toBe(true)
  const first = { deck: id, slide: grown.slides[0]! }
  const show = async (next: Shell, shown = first) =>
    act(async () => root.render(<DeckView shown={shown} remote={remote} shell={next} />))
  await show(shell)
  return Object.assign(show, { remote })
}

export async function openSlide(say: NonNullable<Shell["say"]>) {
  const show = await open({ ...panel, say })
  await click(button("Slides view"))
  await pickLayer()
  return show
}

export const deleteLayer = async (remote: ReturnType<typeof memoryDoomRemote>) => {
  const [layer] = doom.childrenOf(grown.doom, grown.slides[0]!)
  await act(async () => {
    await remote.edit({
      deck: id,
      edit: {
        once: "gone",
        author: { kind: "person", id: "other" },
        writes: [{ node: layer!.id, prop: "parent", value: null }],
      },
    })
  })
}

export const openCopy = async (remote: ReturnType<typeof memoryDoomRemote>, say: NonNullable<Shell["say"]>) => {
  const place = document.createElement("div")
  document.body.append(place)
  const copy = createRoot(place)
  host = place
  await act(async () =>
    copy.render(<DeckView shown={{ deck: id, slide: grown.slides[0]! }} remote={remote} shell={{ ...panel, say }} />),
  )
  return async () => {
    await act(async () => copy.unmount())
    place.remove()
  }
}

export const look = (at: HTMLDivElement) => {
  host = at
}
