import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { paintFrames, settle, whenIdle } from "./paint-frames"

let shown: DocumentVisibilityState = "visible"

beforeEach(async () => {
  const jsdomName = "jsdom"
  const jsdom = (await import(jsdomName)) as {
    JSDOM: new (html: string) => { readonly window: Window & typeof globalThis }
  }
  const { window } = new jsdom.JSDOM("<!doctype html><html><body></body></html>")
  Object.defineProperty(window.document, "visibilityState", { configurable: true, get: () => shown })
  const loading = new EventTarget()
  Object.defineProperty(window.document, "fonts", {
    configurable: true,
    value: Object.assign(loading, { ready: Promise.resolve() }),
  })
  vi.stubGlobal("document", window.document)
  vi.stubGlobal("MutationObserver", window.MutationObserver)
})

afterEach(() => {
  shown = "visible"
  vi.unstubAllGlobals()
})

const settledWithin = async (work: Promise<void>, ms: number) =>
  Promise.race([work.then(() => true), new Promise<boolean>((resolve) => setTimeout(() => resolve(false), ms))])

it("waits two animation frames in a tab the person can see", async () => {
  const frames: FrameRequestCallback[] = []
  vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => frames.push(frame))
  const painted = paintFrames()
  expect(await settledWithin(painted, 20)).toBe(false)
  frames.shift()?.(0)
  expect(await settledWithin(painted, 20)).toBe(false)
  frames.shift()?.(0)
  expect(await settledWithin(painted, 20)).toBe(true)
})

it("goes on without animation frames in a background tab, which never gets them", async () => {
  vi.stubGlobal("requestAnimationFrame", () => 0)
  shown = "hidden"
  expect(await settledWithin(paintFrames(), 50)).toBe(true)
})

it("goes on when the tab moves to the background while it waits for a frame", async () => {
  vi.stubGlobal("requestAnimationFrame", () => 0)
  const painted = paintFrames()
  expect(await settledWithin(painted, 20)).toBe(false)
  shown = "hidden"
  document.dispatchEvent(new (document.defaultView ?? window).Event("visibilitychange"))
  expect(await settledWithin(painted, 50)).toBe(true)
})

it("does not wait for an idle moment in a background tab", async () => {
  vi.stubGlobal("requestIdleCallback", () => 0)
  shown = "hidden"
  expect(await settledWithin(whenIdle(2_000), 50)).toBe(true)
})

it("waits in a background tab until a slow icon or font lands in the painted slide", async () => {
  vi.stubGlobal("requestAnimationFrame", () => 0)
  shown = "hidden"
  const host = document.createElement("div")
  host.setAttribute("data-pending", "")
  document.body.append(host)
  setTimeout(() => host.removeAttribute("data-pending"), 300)
  await settle(host, (each) => !each.hasAttribute("data-pending"), 120, 4_000)
  expect(host.hasAttribute("data-pending")).toBe(false)
})

it("gives up in a background tab once its time is spent", async () => {
  shown = "hidden"
  const host = document.createElement("div")
  const started = Date.now()
  await settle(host, () => false, 120, 100)
  expect(Date.now() - started).toBeGreaterThanOrEqual(90)
})
