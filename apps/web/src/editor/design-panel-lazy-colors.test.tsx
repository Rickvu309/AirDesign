import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { act, createElement } from "react"
import type { Root } from "react-dom/client"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import * as colorChoices from "@/design/color-choices"
import { colorFileCopy } from "@/copy/color-copy"
import { OpenProduct } from "@/lib/open-product"
import type { EditorClient } from "./deck-session/index"

let browserWindow: Window & typeof globalThis
let createRoot: typeof import("react-dom/client").createRoot
let DesignPanel: typeof import("./design-panel/index").DesignPanel
let paletteOf: typeof import("./design-panel/index").paletteOf
let mountedHost: HTMLDivElement | null = null
let mountedRoot: Root | null = null

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = await import(name)
  browserWindow = new JSDOM("<!doctype html><html><body></body></html>", { pretendToBeVisual: true }).window
  browserWindow.Element.prototype.getAnimations = () => []
  for (const key of [
    "window",
    "document",
    "Node",
    "Element",
    "HTMLElement",
    "SVGElement",
    "HTMLInputElement",
    "HTMLButtonElement",
    "MouseEvent",
    "PointerEvent",
    "KeyboardEvent",
    "FocusEvent",
    "MutationObserver",
    "AbortController",
    "AbortSignal",
    "DOMRect",
    "getComputedStyle",
    "requestAnimationFrame",
    "cancelAnimationFrame",
  ]) {
    const value = (browserWindow as unknown as Record<string, unknown>)[key]
    if (value !== undefined) vi.stubGlobal(key, value)
  }
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  createRoot = (await import("react-dom/client")).createRoot
  const panel = await import("./design-panel/index")
  DesignPanel = panel.DesignPanel
  paletteOf = panel.paletteOf
}, 30_000)

afterEach(async () => {
  if (mountedRoot !== null) {
    await act(async () => {
      mountedRoot?.unmount()
    })
    mountedRoot = null
  }
  mountedHost?.remove()
  mountedHost = null
})

afterAll(() => {
  vi.unstubAllGlobals()
  browserWindow.close()
})

const box = (x: number) => ({ x, y: 40, w: 160, h: 100, rotation: 0, flipH: false, flipV: false })

function makeClient(initial: doom.Doom): EditorClient & { emit(writes: readonly doom.Write[]): void } {
  let current = initial
  let seq = 1
  const listeners = new Set<() => void>()
  const emit = (writes: readonly doom.Write[]) => {
    seq += 1
    const applied = doom.applyEdit(current, {
      once: `lazy-${String(seq)}`,
      rev: doom.rev(seq),
      author: { kind: "person", id: "tester" },
      writes,
    })
    if (doom.isRefusal(applied)) throw new Error(`edit refused: ${JSON.stringify(applied)}`)
    current = applied
    for (const listener of listeners) listener()
  }
  return {
    view: () => current,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    push: (writes: readonly doom.Write[]) => emit(writes),
    emit,
  } as unknown as EditorClient & { emit(writes: readonly doom.Write[]): void }
}

const hash = "#"

describe("DesignPanel lazy deck colors", () => {
  it("skips full-deck color scans while color pickers are closed and populates Others in this deck when opened", async () => {
    const built = doom.doomFromTree({
      theme: testTheme,
      slides: [
        {
          children: [
            {
              type: "shape",
              props: {
                box: box(40),
                geometry: { kind: "preset", name: "rect" },
                fills: [{ kind: "solid", color: `${hash}123456` }],
              },
            },
          ],
        },
        {
          children: [
            {
              type: "shape",
              props: {
                box: box(40),
                geometry: { kind: "preset", name: "rect" },
                fills: [{ kind: "solid", color: `${hash}ab12cd` }],
              },
            },
          ],
        },
      ],
    })
    const [slide0, slide1] = built.slides
    const shape0 = doom.childrenOf(built.doom, slide0!)[0]!.id
    const shape1 = doom.childrenOf(built.doom, slide1!)[0]!.id
    const client = makeClient(built.doom)

    const palette = paletteOf(built.doom, testTheme)
    let nodeScans = 0
    const origValues = Object.getPrototypeOf(built.doom.nodes).values as () => IterableIterator<doom.Node>
    const valuesSpy = vi.spyOn(Object.getPrototypeOf(built.doom.nodes), "values").mockImplementation(function (
      this: doom.Doom["nodes"],
    ) {
      nodeScans += 1
      return origValues.call(this)
    })
    expect(palette.templateColors.length).toBeGreaterThan(0)
    expect(nodeScans).toBe(0)
    expect(palette.deck).toContain("123456")
    expect(palette.deck).toContain("AB12CD")
    expect(nodeScans).toBe(1)
    expect(palette.deck).toContain("123456")
    expect(nodeScans).toBe(1)
    valuesSpy.mockRestore()

    const deckChoicesSpy = vi.spyOn(colorChoices, "deckChoices")

    mountedHost = document.createElement("div")
    document.body.append(mountedHost)
    mountedRoot = createRoot(mountedHost)
    await act(async () => {
      mountedRoot!.render(
        createElement(
          OpenProduct,
          { value: "deck" },
          createElement(DesignPanel, {
            deck: "lazy-colors",
            client,
            slide: slide0!,
            slideNumber: 1,
            selection: { ids: [], inside: null },
            onSelection: () => {},
            caret: null,
            onCrop: () => {},
            onLinkWords: () => {},
            onFormatText: () => {},
          }),
        ),
      )
    })

    for (let i = 0; i < 10; i += 1) {
      await act(async () => {
        client.emit([
          {
            node: i % 2 === 0 ? shape0 : shape1,
            prop: "box",
            value: box(40 + i),
          },
        ])
      })
    }
    await act(async () => {
      client.emit([
        {
          node: shape1,
          prop: "fills",
          base: doom.rev(1),
          value: [{ kind: "solid", color: `${hash}ff00aa` }],
        },
      ])
    })

    expect(deckChoicesSpy).not.toHaveBeenCalled()

    const swatchTrigger = mountedHost.querySelector<HTMLButtonElement>("[data-design-swatch]")
    expect(swatchTrigger).not.toBeNull()
    await act(async () => {
      swatchTrigger!.click()
    })

    const othersGroup = document.querySelector(`[aria-label="${colorFileCopy.deck.others}"]`)
    expect(othersGroup).not.toBeNull()
    const labels = [...othersGroup!.querySelectorAll("button")].map((button) => button.getAttribute("aria-label"))
    expect(labels).toContain("123456")
    expect(labels).toContain("FF00AA")
    expect(deckChoicesSpy).toHaveBeenCalled()

    deckChoicesSpy.mockRestore()
  })
})
