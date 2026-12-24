import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest"
import { openSledge } from "./sledge-scene"

const frames = new Map<number, FrameRequestCallback>()
let clock = 0
let ids = 0
let mostAtOnce = 0
let scene: ReturnType<typeof openSledge>

function play(seconds: number) {
  let shown = 0
  for (const end = clock + seconds * 1000; clock < end;) {
    clock += 1000 / 60
    const due = [...frames.values()]
    frames.clear()
    mostAtOnce = Math.max(mostAtOnce, due.length)
    if (due.length > 0) shown++
    for (const each of due) each(clock)
    vi.advanceTimersByTime(1000 / 60)
  }
  return shown
}

function open(quiet: boolean) {
  const canvas = document.createElement("canvas")
  const calls: string[] = []
  const pen = new Proxy(
    {},
    { get: (target, key) => Reflect.get(target, key) ?? (() => void calls.push(String(key))), set: Reflect.set },
  )
  Reflect.set(canvas, "getContext", () => pen)
  scene = openSledge(
    canvas,
    () => quiet,
    () => 0.5,
  )
  return calls
}

let page: Window & typeof globalThis

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as { JSDOM: new (html: string) => { window: Window & typeof globalThis } }
  page = new JSDOM("<!doctype html><html><body></body></html>").window
})

beforeEach(() => {
  mostAtOnce = 0
  vi.useFakeTimers()
  vi.stubGlobal("window", globalThis)
  vi.stubGlobal("document", page.document)
  vi.stubGlobal("Path2D", class {})
  vi.stubGlobal("requestAnimationFrame", (each: FrameRequestCallback) => {
    frames.set(++ids, each)
    return ids
  })
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id))
})
afterEach(() => {
  scene?.close()
  frames.clear()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test("Aira walks in with the sledge, comes to rest, and then asks for no frames", () => {
  open(false)
  expect(play(3)).toBeGreaterThan(150)
  play(5)
  expect(play(1)).toBe(0)
})

test("the present opens once however often it is clicked, and rests again", () => {
  open(false)
  play(8)
  scene?.openPresent()
  scene?.openPresent()
  expect(play(1)).toBeGreaterThan(55)
  play(6)
  expect(play(1)).toBe(0)
})

test("with reduced motion the scene is one still picture, and a click still brings a gift", () => {
  const calls = open(true)
  expect(calls.length).toBeGreaterThan(0)
  const before = calls.length
  scene?.openPresent()
  expect(calls.length).toBeGreaterThan(before)
  expect(frames.size).toBe(0)
  expect(play(20)).toBe(0)
})

test("one frame is asked for at a time, one idle timer waits, and closing leaves neither", () => {
  open(false)
  for (let round = 0; round < 3; round++) {
    play(8)
    scene?.openPresent()
  }
  play(8)
  expect(mostAtOnce).toBe(1)
  expect(vi.getTimerCount()).toBe(1)
  play(12)
  scene?.close()
  expect(frames.size).toBe(0)
  expect(vi.getTimerCount()).toBe(0)
})
