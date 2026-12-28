import type * as doom from "@airdesign/doom"
import { act, createElement, useRef, useState } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import type { GridLayout } from "@/editing/grid-layout"
import { useGridCamera } from "./use-grid-camera"

let browserWindow: Window & typeof globalThis
let mountedHost: HTMLDivElement | null = null
let mountedRoot: Root | null = null

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = await import(name)
  browserWindow = new JSDOM("<!doctype html><html><body></body></html>", { pretendToBeVisual: true }).window
  for (const key of [
    "window",
    "document",
    "Node",
    "Element",
    "HTMLElement",
    "SVGElement",
    "CSSStyleDeclaration",
    "WheelEvent",
    "PointerEvent",
    "KeyboardEvent",
    "DOMRect",
    "getComputedStyle",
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
})

afterEach(async () => {
  vi.useRealTimers()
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

const hundredSlidesLayout: GridLayout = {
  width: 4000,
  height: 15000,
  cards: Array.from({ length: 100 }, (_, index) => ({
    id: `n:${String(index + 1)}` as doom.NodeId,
    index,
    group: Math.floor(index / 4),
    row: Math.floor(index / 4),
    column: index % 4,
    left: (index % 4) * 360,
    top: Math.floor(index / 4) * 240,
    width: 320,
    height: 180,
  })),
}

describe("useGridCamera paintWorld", () => {
  it("sets --grid-scale and --shown-scale once on sheet with zero querySelectorAll during zoom glide, settle, and re-renders", async () => {
    vi.useFakeTimers()
    let rerender: (() => void) | null = null

    function Harness() {
      const sheetRef = useRef<HTMLDivElement | null>(null)
      const [, setTick] = useState(0)
      rerender = () => setTick((n) => n + 1)
      const camera = useGridCamera({
        deck: "grid-camera-test",
        layout: hundredSlidesLayout,
        ringed: [],
        elements: null,
        hand: false,
        onHand: () => {},
        sheet: sheetRef,
        start: { x: 0, y: 0, scale: 0.5 },
      })
      return createElement(
        "div",
        { ...camera.handlers, "data-grid-viewport": true },
        createElement(
          "div",
          { ref: sheetRef, "data-slide-list": true },
          Array.from({ length: 100 }, (_, i) =>
            createElement(
              "div",
              { key: i, "data-grid-card": true },
              createElement("span", { "data-grid-overlay": true }),
              createElement("button", { "data-slide-entry": i + 1 }),
              createElement("span", { "data-slide-number": true }, String(i + 1)),
            ),
          ),
        ),
      )
    }

    mountedHost = document.createElement("div")
    document.body.append(mountedHost)
    mountedRoot = createRoot(mountedHost)
    await act(async () => {
      mountedRoot!.render(createElement(Harness))
    })

    const viewport = mountedHost.querySelector<HTMLElement>("[data-grid-viewport]")!
    const sheet = mountedHost.querySelector<HTMLElement>("[data-slide-list]")!
    expect(sheet.style.getPropertyValue("--grid-scale")).toBe("0.5")
    expect(sheet.style.getPropertyValue("--shown-scale")).toBe("0.5")

    const qsaSpy = vi.spyOn(sheet, "querySelectorAll")
    const setPropSpy = vi.spyOn(CSSStyleDeclaration.prototype, "setProperty")

    for (let i = 0; i < 5; i += 1) {
      await act(async () => {
        rerender?.()
      })
    }
    expect(qsaSpy).not.toHaveBeenCalled()
    expect(setPropSpy).not.toHaveBeenCalled()

    await act(async () => {
      viewport.dispatchEvent(
        new WheelEvent("wheel", {
          deltaX: 20,
          deltaY: 15,
          ctrlKey: false,
          clientX: 200,
          clientY: 200,
          cancelable: true,
        }),
      )
    })
    expect(qsaSpy).not.toHaveBeenCalled()
    expect(setPropSpy).not.toHaveBeenCalled()

    for (let frame = 0; frame < 10; frame += 1) {
      await act(async () => {
        viewport.dispatchEvent(
          new WheelEvent("wheel", { deltaY: -12, ctrlKey: true, clientX: 400, clientY: 300, cancelable: true }),
        )
      })
    }
    expect(qsaSpy).not.toHaveBeenCalled()
    expect(setPropSpy).toHaveBeenCalledTimes(20)
    const zoomedScale = sheet.style.getPropertyValue("--grid-scale")
    expect(Number(zoomedScale)).toBeGreaterThan(0.5)
    expect(sheet.style.getPropertyValue("--shown-scale")).toBe(zoomedScale)
    expect(sheet.querySelector<HTMLElement>("[data-grid-overlay]")!.style.getPropertyValue("--grid-scale")).toBe("")

    setPropSpy.mockClear()
    await act(async () => {
      vi.advanceTimersByTime(200)
    })
    expect(qsaSpy).not.toHaveBeenCalled()
    expect(setPropSpy).not.toHaveBeenCalled()
    expect(sheet.style.getPropertyValue("--grid-scale")).toBe(zoomedScale)
    expect(sheet.style.getPropertyValue("--shown-scale")).toBe(zoomedScale)

    qsaSpy.mockRestore()
    setPropSpy.mockRestore()
  })
})
