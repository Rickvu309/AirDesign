import * as doom from "@airdesign/doom"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import type { CubePainter } from "@/present/cubes/cube-paint"
import { type Arrival, CubeShow } from "@/present/cubes/cube-show"
import { onSlide } from "@/present/cubes/cube-space"

const view = { centre: [0, 0, 0] as const, turn: 0, tilt: 0, away: 100, scale: 10, dx: 0, dy: 0 }
const paint = { color: "white", opacity: 1, weight: 1 }
const tones = { lit: ["white", "white", "white"] }
const cubes = [{ at: [3, 0, 0] as const, tone: "lit" }]
const scene = {
  sketch: { cubes, view, shear: 0, seam: paint, shadow: paint, tones },
  placed: { view, x: 50, y: 50 },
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

type Seen = {
  readonly turn: number
  readonly tilt: number
  readonly away: number
  readonly x: number
  readonly y: number
}

function filming() {
  let next: FrameRequestCallback = () => undefined
  let now = 0
  vi.stubGlobal("requestAnimationFrame", (call: FrameRequestCallback) => {
    next = call
    return 1
  })
  const seen: Seen[] = []
  const host = window.document.createElement("div")
  host.getBoundingClientRect = () => new window.DOMRect(0, 0, 100, 100)
  const show = new CubeShow(
    host,
    { w: 100, h: 100 },
    {
      ...painter(),
      draw: ({ motes }, placed) => {
        const { turn, tilt, away } = placed.view
        const { x, y } = onSlide(placed, motes[0]!.pose.at)
        seen.push({ turn, tilt, away, x, y })
      },
    },
  )
  const run = (frames: number) => {
    for (let frame = 0; frame < frames; frame += 1) next((now += 16))
    return seen.at(-1)!
  }
  return { show, run }
}

it("keeps the camera where it was when a click bursts the cubes halfway through a build", () => {
  const { show, run } = filming()
  show.arrive(arrival(), false)
  const before = run(20).turn
  show.burst([0, 0, 0])
  expect(before).toBeGreaterThan(20)
  expect(Math.abs(run(1).turn - before)).toBeLessThan(before * 0.12)
  expect(run(280).turn).toBeCloseTo(0, 1)
})

it("sweeps the other way round when the talk goes back", () => {
  const { show, run } = filming()
  show.arrive(arrival(), true)
  show.arrive(arrival(), false, -1)
  const back = run(40).turn
  run(200)
  show.arrive(arrival(), false, 1)
  expect(back).toBeLessThan(-20)
  expect(run(40).turn).toBeGreaterThan(20)
})

it("starts the next flight where the camera saw the cubes, however fast the slides change", () => {
  const { show, run } = filming()
  show.arrive(arrival(), true)
  show.arrive(arrival(), false)
  for (let slide = 0; slide < 10; slide += 1) {
    const before = run(30)
    show.arrive(arrival(), false)
    const after = run(1)
    expect(Math.abs(after.x - before.x)).toBeLessThan(2)
    expect(after.turn).toBeCloseTo(0, 0)
    expect(after.away).toBe(view.away)
  }
  const last = run(200)
  expect(last.turn).toBeCloseTo(0, 1)
  expect(last.away).toBeCloseTo(view.away, 1)
})

it("is hit where the camera shows the cubes, not where they will stand", () => {
  const { show, run } = filming()
  show.arrive(arrival(), false)
  for (let at = 0; at < 8; at += 1) {
    const { x, y } = run(10)
    expect(show.hit(x, y)).not.toBeNull()
    expect(show.hit(x + 40, y)).toBeNull()
  }
})

function listening() {
  const heard = { started: 0, faded: 0, closed: 0 }
  const param = () => ({
    setValueAtTime: () => undefined,
    linearRampToValueAtTime: () => undefined,
    exponentialRampToValueAtTime: () => undefined,
    setTargetAtTime: () => (heard.faded += 1),
  })
  const node = () => ({
    gain: param(),
    frequency: param(),
    Q: param(),
    connect: (next: unknown) => next,
    disconnect: () => undefined,
    start: () => (heard.started += 1),
    stop: () => undefined,
  })
  vi.stubGlobal(
    "AudioContext",
    class {
      readonly sampleRate = 8
      readonly currentTime = 0
      readonly destination = {}
      createBuffer = () => ({ getChannelData: () => new Float32Array(8) })
      createGain = node
      createOscillator = node
      createBufferSource = node
      createBiquadFilter = node
      resume = () => Promise.resolve()
      close = () => Promise.resolve((heard.closed += 1))
    },
  )
  return heard
}

it("stays silent until sound is turned on, then plays each move and falls quiet with it", () => {
  const heard = listening()
  const { show, run } = filming()
  show.arrive(arrival(), false)
  run(300)
  expect(heard.started).toBe(0)
  show.listen(true)
  show.arrive(arrival(), false)
  run(1)
  const flown = heard.started
  expect(flown).toBeGreaterThan(0)
  show.burst([0, 0, 0])
  expect(heard.started).toBeGreaterThan(flown)
  const faded = heard.faded
  run(300)
  expect(heard.faded).toBeGreaterThan(faded)
})

it.each(["sound is turned off", "the show ends"])("fades out before it closes when %s halfway through", (how) => {
  vi.useFakeTimers()
  try {
    window.setTimeout = setTimeout as unknown as typeof window.setTimeout
    const heard = listening()
    const { show, run } = filming()
    show.listen(true)
    show.arrive(arrival(), false)
    run(10)
    if (how === "the show ends") show.end()
    else show.listen(false)
    expect(heard).toMatchObject({ faded: 1, closed: 0 })
    vi.advanceTimersByTime(1000)
    expect(heard.closed).toBe(1)
  } finally {
    vi.useRealTimers()
  }
})
