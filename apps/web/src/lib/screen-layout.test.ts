import { expect, it } from "vitest"
import { canEditSidewaysAt, screenLayoutAt, watchScreenLayout } from "./screen-layout"

it.each([
  [393, 852, true, "aira"],
  [344, 882, true, "aira"],
  [412, 968, true, "aira"],
  [366, 860, true, "aira"],
  [744, 860, true, "aira"],
  [860, 744, true, "editor"],
  [836, 842, true, "aira"],
  [768, 1024, true, "aira"],
  [1024, 768, true, "editor"],
  [852, 393, true, "aira"],
  [1366, 650, false, "editor"],
  [1280, 680, false, "editor"],
  [960, 900, false, "editor"],
  [1470, 830, false, "editor"],
  [840, 1200, false, "editor"],
  [839, 900, false, "aira"],
] as const)("a %ix%i window (touch %s) gets the %s layout", (width, height, coarse, layout) => {
  expect(screenLayoutAt({ width, height, coarse })).toBe(layout)
})

it.each([
  [744, 860, true, true],
  [768, 1024, true, true],
  [836, 842, true, true],
  [860, 744, true, false],
  [393, 852, true, false],
  [366, 860, true, false],
  [768, 1024, false, false],
] as const)("a %ix%i window (touch %s) can edit sideways: %s", (width, height, coarse, sideways) => {
  expect(canEditSidewaysAt({ width, height, coarse })).toBe(sideways)
})

async function fakeWindow(width: number, height: number) {
  const module = "jsdom"
  const { JSDOM } = (await import(module)) as { JSDOM: new (html: string) => { window: Window & typeof globalThis } }
  const { window } = new JSDOM("")
  const size = { width, height }
  const root = window.document.documentElement
  Object.defineProperty(root, "clientWidth", { get: () => size.width })
  Object.defineProperty(root, "clientHeight", { get: () => size.height })
  window.matchMedia = (query: string) =>
    ({ matches: query === "(pointer: coarse)", addEventListener() {}, removeEventListener() {} }) as never
  const turn = (nextWidth: number, nextHeight: number) => {
    size.width = nextWidth
    size.height = nextHeight
    window.dispatchEvent(new window.Event("resize"))
  }
  const pointer = (type: string, pointerId: number) => {
    const event = new window.Event(type)
    Object.defineProperty(event, "pointerId", { value: pointerId })
    window.dispatchEvent(event)
  }
  return { window, turn, pointer }
}

it("switches as the window turns, and holds the layout while a pointer is down", async () => {
  const { window, turn, pointer } = await fakeWindow(860, 744)
  const seen: string[] = []
  const stop = watchScreenLayout(window, (layout) => seen.push(layout))

  turn(744, 860)
  expect(seen).toEqual(["aira"])
  turn(860, 744)
  expect(seen).toEqual(["aira", "editor"])

  pointer("pointerdown", 1)
  pointer("pointerdown", 2)
  turn(744, 860)
  expect(seen).toEqual(["aira", "editor"])
  pointer("pointerup", 1)
  expect(seen).toEqual(["aira", "editor"])
  pointer("pointercancel", 2)
  expect(seen).toEqual(["aira", "editor", "aira"])

  stop()
  turn(860, 744)
  expect(seen).toEqual(["aira", "editor", "aira"])
})

it("never switches on a height-only change, so the keyboard rising or hiding keeps the editor", async () => {
  const { window, turn } = await fakeWindow(1024, 768)
  const seen: string[] = []
  const stop = watchScreenLayout(window, (layout) => seen.push(layout))

  turn(1024, 440)
  turn(1024, 300)
  turn(1024, 768)
  expect(seen).toEqual([])
  turn(768, 1024)
  expect(seen).toEqual(["aira"])
  stop()
})

it("ignores a 0 or 1 px window, as a full-page capture briefly makes", async () => {
  const { window, turn } = await fakeWindow(2700, 1340)
  const seen: string[] = []
  const stop = watchScreenLayout(window, (layout) => seen.push(layout))

  turn(1, 1)
  turn(0, 0)
  turn(2700, 5000)
  turn(2700, 1340)
  expect(seen).toEqual([])
  stop()
})
