import * as doom from "@airdesign/doom"
import fc from "fast-check"
import { act, useRef, type PointerEvent as ReactPointerEvent } from "react"
import type { Root } from "react-dom/client"
import { afterAll, beforeAll, expect, it, vi } from "vitest"
import type { CanvasPan } from "./canvas-gestures/use-canvas-pan"
import type { EditorClient } from "./deck-session/index"
import { grow, paint, spot } from "./testing/doom-fixtures"
import { noSelection } from "./deck-session/index"
import { useCanvasPointer } from "./use-canvas-pointer"

type Pointer = ReturnType<typeof useCanvasPointer>

type Op =
  | { readonly kind: "down"; readonly at: number }
  | { readonly kind: "move"; readonly x: number; readonly y: number }
  | { readonly kind: "up" | "cancel" | "blur" | "lost" | "escape" }

let createRoot: typeof import("react-dom/client").createRoot
let close: () => void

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

const deck = grow([
  { type: "shape", props: { box: spot(100, 100, 300, 200), fills: paint } },
  { type: "shape", props: { box: spot(800, 500, 300, 200), fills: paint } },
])
const presses = [
  { x: 250, y: 200 },
  { x: 950, y: 600 },
  { x: 1500, y: 950 },
]

const ops: fc.Arbitrary<Op> = fc.oneof(
  fc.record({ kind: fc.constant("down" as const), at: fc.nat(presses.length - 1) }),
  fc.record({
    kind: fc.constant("move" as const),
    x: fc.integer({ min: 0, max: 1920 }),
    y: fc.integer({ min: 0, max: 1080 }),
  }),
  fc.constantFrom(
    { kind: "up" as const },
    { kind: "cancel" as const },
    { kind: "blur" as const },
    { kind: "lost" as const },
    { kind: "escape" as const },
  ),
)

const pressed = 7

function pointed(x: number, y: number, target: EventTarget, buttons: number) {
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
  readonly built?: ReturnType<typeof grow>
  readonly scale?: number
  readonly painted?: number
  readonly onHover?: (id: string | null) => void
}

async function mounted({ built = deck, scale = 1, painted, onHover = () => {} }: Mount = {}) {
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
      selection: noSelection,
      onSelection: () => {},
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
      setPreview: counted,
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

it("ends every gesture on release, cancel, a lost window, a lost capture or Escape, and a later move writes nothing", async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(ops, { minLength: 1, maxLength: 12 }), async (sequence) => {
      const { pointer, stage, writes, flush, unmount } = await mounted()
      try {
        let at = { x: 0, y: 0 }
        for (const op of sequence) {
          if (op.kind === "down") {
            at = presses[op.at]!
            pointer.down(pointed(at.x, at.y, stage, 1))
          } else if (op.kind === "move") {
            at = { x: op.x, y: op.y }
            pointer.move(pointed(op.x, op.y, stage, pointer.dragging() ? 1 : 0))
            flush()
          } else {
            if (op.kind === "up") pointer.up(pointed(at.x, at.y, stage, 0))
            else if (op.kind === "cancel") pointer.cancel()
            else if (op.kind === "blur") window.dispatchEvent(new Event("blur"))
            else if (op.kind === "lost") stage.releasePointerCapture(pressed)
            else pointer.cancelDrag()
            expect(pointer.dragging()).toBe(false)
            const before = writes.count
            pointer.move(pointed(at.x + 200, at.y + 120, stage, 0))
            flush()
            expect(pointer.dragging()).toBe(false)
            expect(writes.count).toBe(before)
          }
        }
      } finally {
        await unmount()
      }
    }),
    { numRuns: 150 },
  )
})

const across = grow([
  {
    type: "shape",
    name: "line",
    props: {
      box: spot(0, 0, 1920, 1080),
      geometry: {
        kind: "line" as const,
        start: { x: 100, y: 500 },
        end: { x: 1800, y: 500 },
        route: "straight" as const,
        arrows: ["none", "none"] as const,
      },
      strokes: paint,
    },
  },
])

it("reaches a line within the same screen distance at the scale the Grid painted, whatever scale the editor last rendered", async () => {
  const scales = fc.constantFrom(0.05, 0.1, 0.25, 0.5, 1, 2)
  await fc.assert(
    fc.asyncProperty(
      scales,
      scales,
      fc.oneof(fc.integer({ min: 0, max: 3 }), fc.integer({ min: 7, max: 80 })),
      fc.boolean(),
      async (painted, rendered, away, above) => {
        let hovered: string | null = "unset"
        const { pointer, stage, flush, unmount } = await mounted({
          built: across,
          scale: rendered,
          painted,
          onHover: (id) => {
            hovered = id
          },
        })
        try {
          const y = 500 * painted + (above ? -away : away)
          pointer.move(pointed(900 * painted, y, stage, 0))
          flush()
          expect(hovered !== null && hovered !== "unset", `${String(away)} px from the line`).toBe(away <= 3)
        } finally {
          await unmount()
        }
      },
    ),
    { numRuns: 60 },
  )
})
