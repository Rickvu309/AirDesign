import * as doom from "@airdesign/doom"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import type { CubePainter } from "@/present/cubes/cube-paint"
import { type Arrival, CubeShow } from "@/present/cubes/cube-show"

const view = { centre: [0, 0, 0] as const, turn: 0, tilt: 0, away: 100, scale: 10, dx: 0, dy: 0 }
const paint = { color: "white", opacity: 1, weight: 1 }
const tones = { lit: ["white", "white", "white"] }
const cubes = [{ at: [0, 0, 0] as const, tone: "lit" }]
const scene = {
  sketch: { cubes, view, shear: 0, seam: paint, shadow: paint, tones },
  placed: { view, x: 0, y: 0 },
}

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
  return { scene, frame, layer }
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

it("keeps the camera where it was when a click bursts the cubes halfway through a build", () => {
  let next: FrameRequestCallback = () => undefined
  vi.stubGlobal("requestAnimationFrame", (call: FrameRequestCallback) => {
    next = call
    return 1
  })
  const turns: number[] = []
  const show = new CubeShow(
    window.document.createElement("div"),
    { w: 100, h: 100 },
    { ...painter(), draw: (_swarm, { view: seen }) => void turns.push(seen.turn) },
  )
  show.arrive(arrival(), false)
  for (let frame = 0; frame < 20; frame += 1) next(frame * 16)
  const before = turns.at(-1)!
  show.burst([0, 0, 0])
  next(20 * 16)
  expect(before).toBeGreaterThan(20)
  expect(Math.abs(turns.at(-1)! - before)).toBeLessThan(before * 0.12)
  for (let frame = 21; frame < 300; frame += 1) next(frame * 16)
  expect(turns.at(-1)).toBeCloseTo(0, 1)
})
