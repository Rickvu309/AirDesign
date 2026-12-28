import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { createDoomDeck, memoryDoomRemote, memoryStorage } from "@airdesign/live"
import { act, useSyncExternalStore } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { geometryOf } from "@/editing/slide-geometry"
import { toldDeck, type EditorClient } from "../deck-session/index"
import { useCanvasKeys } from "./use-canvas-keys"

let host: HTMLDivElement
let root: Root
let browser: Window & typeof globalThis

beforeEach(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  browser = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" }).window
  for (const [key, value] of Object.entries({
    window: browser,
    document: browser.document,
    HTMLElement: browser.HTMLElement,
    Element: browser.Element,
    Node: browser.Node,
    KeyboardEvent: browser.KeyboardEvent,
    IS_REACT_ACT_ENVIRONMENT: true,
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

function Harness({
  client,
  slide,
  target,
}: {
  readonly client: EditorClient
  readonly slide: doom.NodeId
  readonly target: doom.NodeId
}) {
  const view = useSyncExternalStore(client.subscribe, client.view, client.view)
  const box = doom.propOf(view.nodes.get(target), "box")!
  const geometry = geometryOf([
    {
      id: target,
      kind: "shape",
      box,
      children: [],
    } as unknown as Parameters<typeof geometryOf>[0][number],
  ])
  useCanvasKeys({
    client,
    view,
    geometry,
    measure: null,
    selection: { ids: [target], inside: null },
    slide,
    onSelection: () => undefined,
    onTool: () => undefined,
    onZoom: () => undefined,
    onSpace: () => undefined,
    cancelDrag: () => false,
    dragging: () => false,
    onHistory: () => undefined,
    onEditText: () => undefined,
    onActions: () => undefined,
    cropping: false,
    onCropEnd: () => undefined,
  })
  return null
}

describe("canvas arrow-key nudge coalescing", () => {
  it("coalesces held ArrowRight repeats into one undo step while keeping discrete taps separate", async () => {
    const grown = doom.doomFromTree({
      theme: testTheme,
      slides: [
        {
          children: [
            {
              type: "shape",
              name: "Box",
              props: {
                box: { x: 40, y: 40, w: 120, h: 80, rotation: 0, flipH: false, flipV: false },
              },
            },
          ],
        },
      ],
    })
    const made = await createDoomDeck(memoryDoomRemote(grown.edit), "deck", { storage: memoryStorage() })
    if (!made.ok) throw new Error("failed to open deck")
    const client = toldDeck({ ...made.deck, role: () => "owner" })
    const slide = doom.slidesOf(client.view())[0]!.id
    const target = doom.childrenOf(client.view(), slide)[0]!.id

    await act(async () => {
      root.render(<Harness client={client} slide={slide} target={target} />)
    })

    for (let i = 0; i < 20; i++) {
      await act(async () => {
        window.dispatchEvent(
          new browser.KeyboardEvent("keydown", { key: "ArrowRight", repeat: i > 0, bubbles: true, cancelable: true }),
        )
      })
    }
    await act(async () => {
      window.dispatchEvent(new browser.KeyboardEvent("keyup", { key: "ArrowRight", bubbles: true, cancelable: true }))
    })
    expect(doom.propOf(client.view().nodes.get(target), "box")!.x).toBe(60)

    await act(async () => {
      client.undo()
    })
    expect(doom.propOf(client.view().nodes.get(target), "box")!.x).toBe(40)

    await act(async () => {
      client.redo()
    })
    expect(doom.propOf(client.view().nodes.get(target), "box")!.x).toBe(60)

    await act(async () => {
      window.dispatchEvent(
        new browser.KeyboardEvent("keydown", { key: "ArrowRight", repeat: false, bubbles: true, cancelable: true }),
      )
      window.dispatchEvent(new browser.KeyboardEvent("keyup", { key: "ArrowRight", bubbles: true, cancelable: true }))
    })
    await act(async () => {
      window.dispatchEvent(
        new browser.KeyboardEvent("keydown", { key: "ArrowRight", repeat: false, bubbles: true, cancelable: true }),
      )
      window.dispatchEvent(new browser.KeyboardEvent("keyup", { key: "ArrowRight", bubbles: true, cancelable: true }))
    })
    expect(doom.propOf(client.view().nodes.get(target), "box")!.x).toBe(62)

    await act(async () => {
      client.undo()
    })
    expect(doom.propOf(client.view().nodes.get(target), "box")!.x).toBe(61)
  })
})
