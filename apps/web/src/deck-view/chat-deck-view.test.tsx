import { deckFormat, viewTools } from "@airdesign/catalog"
import { doomFromTree, foldToJson } from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { deckViewCopy } from "@/copy/deck-view-copy"
import { ChatDeckView } from "./chat-deck-view"
import { connectChatHost, type ChatHost, type HostState } from "./chat-host"

vi.mock("./chat-host", () => ({ connectChatHost: vi.fn(), parentLine: vi.fn() }))

const id = "trips"
const growth = {
  type: "shape" as const,
  name: "Growth",
  props: {
    box: { x: 0, y: 0, w: 500, h: 300, rotation: 0, flipH: false, flipV: false },
    geometry: { kind: "preset" as const, name: "rect" as const },
    fills: [{ kind: "solid" as const, color: { var: "accent1" as const } }],
  },
}
const grown = doomFromTree({ theme: testTheme, slides: [{ children: [] }, { children: [growth] }, { children: [] }] })

let host: HTMLDivElement
let root: Root
let browser: Window & typeof globalThis

beforeEach(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  browser = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" }).window
  Object.defineProperties(browser.HTMLElement.prototype, {
    clientWidth: { value: 300 },
    clientHeight: { value: 250 },
    animate: { value: () => undefined },
    scrollIntoView: { value: () => undefined },
  })
  Object.defineProperty(browser, "matchMedia", {
    value: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
  })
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
    requestAnimationFrame: (): number => 0,
    cancelAnimationFrame: (): void => undefined,
  }))
    vi.stubGlobal(key, value)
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
const tile = (index: number) => find<HTMLButtonElement>(`[data-view-tile="${grown.slides[index]!}"]`)
const click = async (at: HTMLElement) => act(async () => at.click())

it("rests an older copy when a newer one opens, and takes the deck back when the person asks", async () => {
  const sibling: { postMessage: (data: unknown) => void } = { postMessage: () => undefined }
  vi.stubGlobal(
    "BroadcastChannel",
    class {
      onmessage: ((event: { data: unknown }) => void) | null = null
      constructor(name: string) {
        if (name === `airdesign-view:${id}`) sibling.postMessage = (data) => this.onmessage?.({ data })
      }
      postMessage() {}
      close() {}
    },
  )
  const tellModel = vi.fn<NonNullable<ChatHost["tellModel"]>>()
  const say = vi.fn<NonNullable<ChatHost["say"]>>(async () => true)
  const waits: { ended: boolean }[] = []
  const { rev } = grown.doom
  const state: HostState = { shown: { deck: id, rev: 4 }, context: { displayMode: "fullscreen" } }
  vi.mocked(connectChatHost).mockResolvedValue({
    callTool: (name, _args, signal) =>
      name === viewTools.open
        ? Promise.resolve({ ok: true, deck: id, rev, format: deckFormat, fold: foldToJson(grown.doom) })
        : new Promise((_, reject) => {
            const wait = { ended: false }
            waits.push(wait)
            signal?.addEventListener("abort", () => {
              wait.ended = true
              reject(signal.reason as Error)
            })
          }),
    openLink() {},
    sizeTo() {},
    tellModel,
    say,
    requestDisplayMode: async () => undefined,
    state: () => state,
    subscribe: () => () => {},
    closed: new AbortController().signal,
  })
  await act(async () => root.render(<ChatDeckView />))
  await vi.waitFor(() => expect(waits).toEqual([{ ended: false }]))
  await click(tile(1))
  expect(tellModel).toHaveBeenLastCalledWith(expect.objectContaining({ slideNumber: 2 }))
  await click(find("[data-view-slide]"))
  await click(find(".deck-view-note-quick button"))

  await act(async () => sibling.postMessage({ id: "newer", rev: 9, chosen: 0 }))
  expect(waits).toEqual([{ ended: true }])
  expect(find("[data-view-resting]").textContent).toContain(deckViewCopy.resting)
  expect(tellModel).toHaveBeenLastCalledWith(null)
  await click(find(".deck-view-send button"))
  expect(say).not.toHaveBeenCalled()
  const quiet = tellModel.mock.calls.length
  await click(tile(2))
  expect(tellModel).toHaveBeenCalledTimes(quiet)

  await click(find<HTMLButtonElement>("[data-view-resting] button"))
  expect(host.querySelector("[data-view-resting]")).toBeNull()
  await vi.waitFor(() => expect(waits).toEqual([{ ended: true }, { ended: false }]))
  expect(tellModel).toHaveBeenLastCalledWith(expect.objectContaining({ slideNumber: 3 }))
  await click(find(".deck-view-send button"))
  expect(say.mock.calls[0]?.[0]).toContain("Growth")
})
