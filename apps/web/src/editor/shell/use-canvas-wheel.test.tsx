import { act, useRef } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useCanvasWheel } from "./use-canvas-wheel"

let browser: Window & typeof globalThis
let host: HTMLDivElement
let root: Root | undefined

beforeEach(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: object) => { window: Window & typeof globalThis }
  }
  browser = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "http://localhost/s/test",
    pretendToBeVisual: true,
  }).window
  for (const [key, value] of Object.entries({
    window: browser,
    document: browser.document,
    HTMLElement: browser.HTMLElement,
    Event: browser.Event,
    WheelEvent: browser.WheelEvent,
    MouseEvent: browser.MouseEvent,
    PointerEvent: browser.MouseEvent,
    IS_REACT_ACT_ENVIRONMENT: true,
  }))
    vi.stubGlobal(key, value)
  host = browser.document.createElement("div")
  browser.document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root?.unmount())
  vi.unstubAllGlobals()
  browser.close()
})

function Harness({
  liveScale,
  glideZoom,
  glidePan,
  settleGlide,
  moveTo,
}: {
  readonly liveScale: () => number
  readonly glideZoom: (next: number, about?: { readonly clientX: number; readonly clientY: number }) => void
  readonly glidePan: (delta: { readonly x: number; readonly y: number }) => boolean
  readonly settleGlide: () => void
  readonly moveTo: (point: { readonly x: number; readonly y: number }) => void
}) {
  const stage = useRef<HTMLDivElement>(null)
  useCanvasWheel({
    stage,
    viewport: { w: 1000, h: 700 },
    liveScale,
    pan: { position: () => ({ x: 0, y: 0 }), moveTo },
    glideZoom,
    glidePan,
    settleGlide,
  })
  return <div ref={stage} data-stage="" />
}

describe("useCanvasWheel", () => {
  it("accumulates rapid wheel zoom deltas via liveScale and normalizes deltaMode", async () => {
    let scale = 1
    const zooms: number[] = []
    await act(async () => {
      root!.render(
        <Harness
          liveScale={() => scale}
          glideZoom={(next) => {
            scale = next
            zooms.push(next)
          }}
          glidePan={() => false}
          settleGlide={() => undefined}
          moveTo={() => undefined}
        />,
      )
    })
    const stage = host.querySelector<HTMLElement>("[data-stage]")!
    for (let i = 0; i < 5; i += 1) {
      stage.dispatchEvent(
        new browser.WheelEvent("wheel", {
          bubbles: true,
          cancelable: true,
          ctrlKey: true,
          deltaY: -5,
          deltaMode: 0,
          clientX: 400,
          clientY: 300,
        }),
      )
    }
    expect(zooms).toHaveLength(5)
    expect(scale).toBeCloseTo(Math.exp(25 * 0.01), 6)

    const beforeLine = scale
    stage.dispatchEvent(
      new browser.WheelEvent("wheel", {
        bubbles: true,
        cancelable: true,
        ctrlKey: true,
        deltaY: -3,
        deltaMode: 1,
        clientX: 400,
        clientY: 300,
      }),
    )
    expect(scale / beforeLine).toBeGreaterThan(1.15)
    expect(scale / beforeLine).toBeLessThan(1.2)
  })

  it("handles Safari gesturestart/gesturechange/gestureend with pointer fallback and settles on end", async () => {
    let scale = 1
    const abouts: ({ readonly clientX: number; readonly clientY: number } | undefined)[] = []
    let settled = 0
    await act(async () => {
      root!.render(
        <Harness
          liveScale={() => scale}
          glideZoom={(next, about) => {
            scale = next
            abouts.push(about)
          }}
          glidePan={() => false}
          settleGlide={() => {
            settled += 1
          }}
          moveTo={() => undefined}
        />,
      )
    })
    const stage = host.querySelector<HTMLElement>("[data-stage]")!
    stage.dispatchEvent(new browser.MouseEvent("pointermove", { bubbles: true, clientX: 320, clientY: 240 }))

    const start = new browser.Event("gesturestart", { bubbles: true, cancelable: true })
    Object.assign(start, { scale: 1 })
    stage.dispatchEvent(start)

    stage.dispatchEvent(
      new browser.WheelEvent("wheel", {
        bubbles: true,
        cancelable: true,
        ctrlKey: true,
        deltaY: -10,
        deltaMode: 0,
      }),
    )
    expect(scale).toBe(1)

    const change = new browser.Event("gesturechange", { bubbles: true, cancelable: true })
    Object.assign(change, { scale: 1.5, clientX: 0, clientY: 0 })
    stage.dispatchEvent(change)
    expect(scale).toBeCloseTo(1.5, 6)
    expect(abouts.at(-1)).toEqual({ clientX: 320, clientY: 240 })

    const end = new browser.Event("gestureend", { bubbles: true, cancelable: true })
    stage.dispatchEvent(end)
    expect(settled).toBe(1)
  })

  it("routes non-ctrl wheel pan through glidePan when gliding and pan.moveTo when idle", async () => {
    let gliding = true
    const glidePans: { readonly x: number; readonly y: number }[] = []
    const regularPans: { readonly x: number; readonly y: number }[] = []
    await act(async () => {
      root!.render(
        <Harness
          liveScale={() => 1}
          glideZoom={() => undefined}
          glidePan={(delta) => {
            if (!gliding) return false
            glidePans.push(delta)
            return true
          }}
          settleGlide={() => undefined}
          moveTo={(point) => regularPans.push(point)}
        />,
      )
    })
    const stage = host.querySelector<HTMLElement>("[data-stage]")!
    stage.dispatchEvent(
      new browser.WheelEvent("wheel", { bubbles: true, cancelable: true, deltaX: 12, deltaY: 24, deltaMode: 0 }),
    )
    expect(glidePans).toEqual([{ x: -12, y: -24 }])
    expect(regularPans).toEqual([])

    gliding = false
    stage.dispatchEvent(
      new browser.WheelEvent("wheel", { bubbles: true, cancelable: true, deltaX: 12, deltaY: 24, deltaMode: 0 }),
    )
    expect(regularPans).toEqual([{ x: -12, y: -24 }])
  })
})
