import * as doom from "@airdesign/doom"
import { act, useRef, type PointerEvent as ReactPointerEvent } from "react"
import type { Root } from "react-dom/client"
import { afterAll, beforeAll, vi } from "vitest"
import type { CanvasPan, Preview } from "../canvas-gestures/index"
import type { EditorClient, Selection } from "../deck-session/index"
import type { grow } from "./doom-fixtures"
import { noSelection } from "../deck-session/index"
import { useCanvasPointer } from "../canvas-gestures/index"

type Pointer = ReturnType<typeof useCanvasPointer>

let createRoot: typeof import("react-dom/client").createRoot
let close: () => void

export function inJsdom() {
  beforeAll(async () => {
    const name = "jsdom"
    const { JSDOM } = (await import(name)) as {
      JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
    }
    const { window } = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" })
    close = () => window.close()
    for (const [key, value] of Object.entries({
      window,
      document: window.document,
      HTMLElement: window.HTMLElement,
      Element: window.Element,
      Node: window.Node,
      Event: window.Event,
      KeyboardEvent: window.KeyboardEvent,
      MouseEvent: window.MouseEvent,
      IS_REACT_ACT_ENVIRONMENT: true,
    }))
      vi.stubGlobal(key, value)
    createRoot = (await import("react-dom/client")).createRoot
  })

  afterAll(() => {
    close()
    vi.unstubAllGlobals()
  })
}

export const pressed = 7

export function pointed(x: number, y: number, target: EventTarget, buttons: number) {
  return {
    button: 0,
    buttons,
    pointerId: pressed,
    clientX: x,
    clientY: y,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    metaKey: false,
    target,
    preventDefault: () => {},
    getModifierState: () => false,
  } as unknown as ReactPointerEvent<HTMLElement>
}

type Mount = {
  readonly built: Pick<ReturnType<typeof grow>, "view" | "geometry" | "measure" | "slides">
  readonly selection?: Selection
  readonly onSelection?: (next: Selection) => void
  readonly onPreview?: (preview: Preview | null) => void
  readonly onPush?: (writes: readonly doom.Write[]) => void
  readonly scale?: number
  readonly painted?: number
  readonly onHover?: (id: string | null) => void
}

export async function mounted({
  built,
  selection = noSelection,
  onSelection = () => {},
  onPreview = () => {},
  onPush = () => {},
  scale = 1,
  painted,
  onHover = () => {},
}: Mount) {
  const host = document.createElement("div")
  document.body.append(host)
  const frames: FrameRequestCallback[] = []
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => frames.push(callback))
  vi.stubGlobal("cancelAnimationFrame", (id: number) => {
    frames[id - 1] = () => {}
  })
  const writes = { count: 0 }
  const counted = <T,>(value: T | null) => {
    if (value !== null) writes.count += 1
  }
  const client = {
    view: () => built.view,
    mint: () => doom.nodeId(`m:${String(writes.count)}`),
    push: (pushed: readonly doom.Write[]) => {
      onPush(pushed)
      writes.count += pushed.length
      return { ok: true }
    },
  } as unknown as EditorClient
  const pan = { position: () => ({ x: 0, y: 0 }), moveTo: () => {} } as unknown as CanvasPan
  const out: { pointer: Pointer | null; stage: HTMLDivElement | null } = { pointer: null, stage: null }
  function Harness() {
    const stage = useRef<HTMLDivElement | null>(null)
    const slideBox = useRef<HTMLDivElement | null>(null)
    out.pointer = useCanvasPointer({
      stage,
      pan,
      slideBox,
      client,
      view: built.view,
      geometry: built.geometry,
      measure: built.measure,
      selection,
      onSelection,
      scale,
      size: { w: 1920, h: 1080 },
      ...(painted === undefined
        ? {}
        : { pointAt: (at: { x: number; y: number }) => ({ x: at.x / painted, y: at.y / painted }) }),
      panning: false,
      texting: false,
      onTextEnd: () => {},
      onTextEdit: () => {},
      onDraw: () => null,
      tool: "move",
      setPreview: (preview: Preview | null) => {
        onPreview(preview)
        counted(preview)
      },
      setMarquee: counted,
      setHover: onHover,
      crop: null,
      onCrop: () => {},
      onCropEnd: () => {},
      slide: built.slides[0]!,
      setFlight: counted,
    })
    return (
      <div
        ref={(element) => {
          stage.current = element
          out.stage = element
          if (element === null) return
          let captured: number | null = null
          element.setPointerCapture = (id) => {
            captured = id
          }
          element.hasPointerCapture = (id) => captured === id
          element.releasePointerCapture = (id) => {
            if (captured !== id) return
            captured = null
            element.dispatchEvent(Object.assign(new Event("lostpointercapture"), { pointerId: id }))
          }
        }}
      >
        <div
          ref={(element) => {
            slideBox.current = element
            if (element === null || painted === undefined) return
            element.getBoundingClientRect = () =>
              ({ left: 0, top: 0, x: 0, y: 0, width: 1920 * painted, height: 1080 * painted }) as DOMRect
          }}
        />
      </div>
    )
  }
  const root: Root = createRoot(host)
  await act(async () => root.render(<Harness />))
  const flush = () => {
    for (const frame of frames.splice(0)) frame(0)
  }
  return {
    pointer: out.pointer!,
    stage: out.stage!,
    writes,
    flush,
    unmount: async () => {
      await act(async () => root.unmount())
      host.remove()
    },
  }
}
