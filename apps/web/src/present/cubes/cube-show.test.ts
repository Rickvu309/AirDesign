import * as doom from "@airdesign/doom"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import type { CubePainter } from "@/present/cubes/cube-paint"
import { type Arrival, CubeShow } from "@/present/cubes/cube-show"

vi.mock("@/present/cubes/cube-frame", async (original) => ({
  ...(await original<typeof import("@/present/cubes/cube-frame")>()),
  sceneOf: () => {
    const view = { centre: [0, 0, 0] as const, turn: 0, tilt: 0, away: 100, scale: 10, dx: 0, dy: 0 }
    const paint = { color: "white", opacity: 1, weight: 1 }
    const tones = { lit: ["white", "white", "white"] }
    const sketch = {
      cubes: [{ at: [0, 0, 0] as const, tone: "lit" }],
      view,
      shear: 0,
      seam: paint,
      shadow: paint,
      tones,
    }
    return { sketch, placed: { view, x: 0, y: 0 } }
  },
}))

let window: Window & typeof globalThis
const held = new Set<HTMLElement>()

beforeEach(async () => {
  const module = "jsdom"
  const { JSDOM } = await import(module)
  window = new JSDOM("<!doctype html><html><body></body></html>").window
  Object.defineProperty(window.HTMLElement.prototype, "animate", {
    configurable: true,
    value(this: HTMLElement, frames: readonly { readonly opacity: number }[]) {
      if (frames.at(-1)!.opacity === 0) held.add(this)
      return { cancel: () => held.delete(this) }
    },
  })
  vi.stubGlobal("window", window)
  vi.stubGlobal("CSS", { escape: (id: string) => id })
  vi.stubGlobal("requestAnimationFrame", () => 1)
  vi.stubGlobal("cancelAnimationFrame", () => undefined)
})

afterEach(() => {
  held.clear()
  vi.unstubAllGlobals()
  window.close()
})

function arrival(): Arrival {
  const layer = window.document.createElement("div")
  layer.innerHTML = '<i data-node="c:1"></i><i data-node="c:2"></i>'
  window.document.body.append(layer)
  const id = doom.nodeId
  const frame = { block: id("b:1"), frame: id("b:2"), drawn: [id("c:1")], said: [id("c:2")] }
  return { shown: { view: doom.emptyDoom, slide: id("s:1") }, frame, layer }
}

const painter = (): CubePainter => ({
  canvas: window.document.createElement("canvas"),
  draw: () => undefined,
  clear: () => undefined,
  lost: () => false,
  end: () => undefined,
})

it.each(["an edit that leaves no cubes to move", "the end of the show"])(
  "shows the slide's own drawing and labels again after %s, even halfway through",
  (how) => {
    const show = new CubeShow(window.document.createElement("div"), { w: 100, h: 100 }, painter())
    show.arrive(arrival(), false)
    expect(held.size).toBe(2)
    if (how === "the end of the show") show.end()
    else show.arrive(null, true)
    expect(held.size).toBe(0)
  },
)
