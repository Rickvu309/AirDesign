import * as doom from "@airdesign/doom"
import type { DrawingLead } from "./drawing-views"
import { testTheme } from "@airdesign/doom/testing"
import { act } from "react"
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest"

const jsdom = "jsdom"
const { JSDOM } = await import(jsdom)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><html><body></body></html>").window
for (const name of ["window", "document", "HTMLElement", "Element", "Node"])
  vi.stubGlobal(name, name === "window" ? window : Reflect.get(window, name))
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
const { createRoot } = await import("react-dom/client")
const { useDrawingsAhead, useNextPictures } = await import("./next-pictures")

type Asked = { readonly name: string; readonly picture: FakeImage }
let wire: Asked[] = []
let decoded: string[] = []

class FakeImage extends EventTarget {
  complete = true
  name = ""
  fetchPriority = ""
  crossOrigin: string | null = null
  set src(url: string) {
    this.name = url.slice(-1)
    this.complete = false
    wire.push({ name: this.name, picture: this })
  }
  removeAttribute() {
    wire = wire.filter(({ picture }) => picture !== this)
  }
  async decode() {
    decoded.push(this.name)
  }
}

const connection = { saveData: false }
vi.stubGlobal("Image", FakeImage)
vi.stubGlobal("navigator", { connection })
afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

const asset = (name: string) => name.repeat(64)
const image = (name: string, more: { readonly recolor?: doom.Color } = {}): doom.Paint => ({
  kind: "image",
  asset: asset(name),
  fit: "fill",
  ...more,
})
const box = { x: 0, y: 0, w: 100, h: 100, rotation: 0, flipH: false, flipV: false }
const layer = (name: string, props: Partial<doom.Props> = {}) => ({
  type: "shape" as const,
  props: { box, fills: [image(name)], ...props },
})
const deckOf = (names: readonly string[]) =>
  doom.doomFromTree({
    theme: testTheme,
    slides: names.map((each) => ({ children: each.split("").map((name) => layer(name)) })),
  }).doom

const onTheWire = () =>
  wire
    .map(({ name }) => name)
    .sort()
    .join("")
const settle = (...names: string[]) => finish("load", names)
const fail = (...names: string[]) => finish("error", names)
const finish = (type: "load" | "error", names: readonly string[]) =>
  act(async () => {
    for (const { name, picture } of wire.filter((each) => names.includes(each.name))) {
      wire = wire.filter((each) => each.picture !== picture)
      picture.complete = true
      picture.dispatchEvent(new Event(type))
      expect(names).toContain(name)
    }
  })

let close = async () => {}
let paint: ReturnType<typeof useNextPictures> = () => undefined
const painted = (names: string) =>
  names
    .split("")
    .map((name) => paint(asset(name), { w: 100, h: 100 })?.slice(-1) ?? "-")
    .join("")
beforeEach(() => {
  wire = []
  decoded = []
  connection.saveData = false
})
afterEach(() => close())

async function show(view: doom.Doom, at = 0, copyUrl?: (asset: string) => string) {
  const root = createRoot(window.document.createElement("div"))
  const slides = doom.slidesOf(view).map(({ id }) => id)
  function Shown({ on }: { readonly on: number }) {
    paint = useNextPictures(view, slides, on, (each) => `/media/${each}`, copyUrl)
    return null
  }
  const go = (on: number) => act(async () => root.render(<Shown on={on} />))
  close = () => act(async () => root.unmount())
  await go(at)
  return go
}

it("asks for the next two slides' pictures only once the slide on screen has all of its own", async () => {
  await show(deckOf(["ab", "c", "d", "e"]))
  expect(onTheWire()).toBe("ab")
  await settle("a")
  expect(onTheWire()).toBe("b")
  expect(wire.map(({ picture }) => picture.fetchPriority)).toEqual(["auto"])
  await settle("b")
  expect(onTheWire()).toBe("c")
  expect(wire.map(({ picture }) => picture.fetchPriority)).toEqual(["low"])
  await settle("c")
  expect(onTheWire()).toBe("d")
  await settle("d")
  expect(onTheWire()).toBe("")
  expect(decoded).toEqual(["c"])
})

it("keeps a picture that is on its way when its slide appears, and asks for nothing twice", async () => {
  const go = await show(deckOf(["a", "b", "c", "d"]))
  await settle("a")
  const [asked] = wire
  await go(1)
  expect(wire).toEqual([asked])
  await settle("b")
  await settle("c")
  expect(onTheWire()).toBe("d")
  await go(0)
  expect(onTheWire()).toBe("a")
})

it("lets go of a later picture when a viewer goes back to a slide that needs its own", async () => {
  const go = await show(deckOf(["a", "b", "c"]))
  await settle("a")
  await settle("b")
  await go(1)
  expect(onTheWire()).toBe("c")
  await go(0)
  expect(onTheWire()).toBe("a")
})

it("gives the line to the slide a viewer jumps to, and asks for nothing past the last slide", async () => {
  const go = await show(deckOf(["a", "b", "c", "d", "e"]))
  await settle("a")
  expect(onTheWire()).toBe("b")
  await go(4)
  expect(onTheWire()).toBe("e")
  await settle("e")
  expect(onTheWire()).toBe("")
})

it("asks for backgrounds and pictures inside groups, and leaves out hidden layers and film files", async () => {
  const { doom: view } = doom.doomFromTree({
    theme: testTheme,
    slides: [
      { children: [] },
      {
        props: { fills: [image("a")] },
        children: [
          { type: "frame", props: { box }, children: [layer("b")] },
          layer("c", { hidden: true }),
          layer("d", { fills: [{ ...image("d"), visible: false }] }),
          layer("e"),
        ],
      },
    ],
  })
  const film = vi.spyOn(doom, "filmMedia").mockReturnValue([asset("e")])
  try {
    await show(view)
    expect(onTheWire()).toBe("a")
    await settle("a")
    expect(onTheWire()).toBe("b")
    await settle("b")
    expect(onTheWire()).toBe("")
  } finally {
    film.mockRestore()
  }
})

it("asks for a recolored picture the way its mask does, so the browser downloads it once", async () => {
  const masked = layer("b", { fills: [image("b", { recolor: { var: "text2" } })] })
  await show(
    doom.doomFromTree({ theme: testTheme, slides: [{ children: [layer("a"), masked] }, { children: [layer("c")] }] })
      .doom,
  )
  expect(wire.map(({ name, picture }) => [name, picture.crossOrigin]).sort()).toEqual([
    ["a", null],
    ["b", "anonymous"],
  ])
})

it("asks for nothing when the viewer saves data", async () => {
  connection.saveData = true
  await show(deckOf(["a", "b", "c"]))
  expect(onTheWire()).toBe("")
})

it("stops at a picture that fails and tries it once more when the connection returns", async () => {
  await show(deckOf(["a", "b", "c"]))
  await settle("a")
  await fail("b")
  expect(onTheWire()).toBe("")
  await act(async () => void window.dispatchEvent(new window.Event("online")))
  expect(onTheWire()).toBe("b")
  await settle("b")
  expect(onTheWire()).toBe("c")
})

it("plans the whole deck's drawings up to 30 MB, every later slide while presenting, and none ahead when the browser saves data", async () => {
  const view = deckOf(["a", "b", "c", "d"])
  const slides = doom.slidesOf(view).map(({ id }) => id)
  const root = createRoot(window.document.createElement("div"))
  const leads: DrawingLead[] = []
  const lead = (now: DrawingLead) => void leads.push(now)
  function Ahead({ at, presenting }: { readonly at: number; readonly presenting: boolean }) {
    useDrawingsAhead(lead, () => view, slides, at, presenting)
    return null
  }
  const plan = async (at: number, presenting: boolean) => {
    await act(async () => root.render(<Ahead at={at} presenting={presenting} />))
    const now = leads.at(-1)!
    return [
      now.slides
        .flatMap(now.on)
        .map((each) => each[0])
        .join(""),
      now.soon,
      now.bytesMost,
    ]
  }
  close = () => act(async () => root.unmount())
  expect(await plan(0, false)).toEqual(["abcd", 1, 30_000_000])
  expect(await plan(2, false)).toEqual(["cdab", 2, 30_000_000])
  expect(await plan(1, true)).toEqual(["bcd", 2, Infinity])
  connection.saveData = true
  expect(await plan(0, false)).toEqual(["ab", 2, 30_000_000])
  expect(await plan(0, true)).toEqual(["abcd", 2, Infinity])
})

const copy = (each: string) => `/copy/${each.toUpperCase()}`

it("paints a small copy of each photo on the slide first, then each original once it is ready to paint", async () => {
  await show(deckOf(["ab", "c"]), 0, copy)
  expect(painted("ab")).toBe("--")
  expect(onTheWire()).toBe("ABa")
  await settle("A", "B")
  expect(painted("ab")).toBe("AB")
  expect(onTheWire()).toBe("ab")
  await settle("b")
  expect(painted("ab")).toBe("Ab")
  await settle("a")
  expect(painted("ab")).toBe("ab")
  expect(decoded.sort()).toEqual(["a", "b"])
  expect(onTheWire()).toBe("c")
  await settle("c")
  expect(painted("c")).toBe("c")
})

it("never goes back to a small copy that lands after its original", async () => {
  await show(deckOf(["a"]), 0, copy)
  await settle("a")
  expect(painted("a")).toBe("a")
  await settle("A")
  expect(painted("a")).toBe("a")
})

it("paints the original as it comes when there is no small copy", async () => {
  await show(deckOf(["ab"]), 0, copy)
  await fail("A", "B")
  expect(painted("ab")).toBe("ab")
  expect(onTheWire()).toBe("ab")
})

it("lets the originals go after ten seconds, and gives the small copies up if none came", async () => {
  vi.useFakeTimers()
  try {
    await show(deckOf(["ab"]), 0, copy)
    expect(onTheWire()).toBe("ABa")
    await act(async () => void (await vi.advanceTimersByTimeAsync(10_000)))
    expect(onTheWire()).toBe("ab")
    expect(painted("ab")).toBe("ab")
    await show(deckOf(["cd"]), 0, copy)
    await settle("C")
    await act(async () => void (await vi.advanceTimersByTimeAsync(10_000)))
    expect(onTheWire()).toBe("Dabcd")
    expect(painted("cd")).toBe("C-")
  } finally {
    vi.useRealTimers()
  }
})

it("keeps the small copy through a dropped connection, and sharpens it once back online", async () => {
  await show(deckOf(["a"]), 0, copy)
  await settle("A")
  await fail("a")
  expect(painted("a")).toBe("A")
  await act(async () => void window.dispatchEvent(new window.Event("online")))
  expect(onTheWire()).toBe("a")
  await settle("a")
  expect(painted("a")).toBe("a")
})

it("keeps a left slide's small copy on screen while it leaves, and asks for none of its originals", async () => {
  const go = await show(deckOf(["ab", "", "", "", "c"]), 0, copy)
  await go(4)
  await settle("A", "B", "C")
  expect(onTheWire()).toBe("c")
  expect(painted("abc")).toBe("ABC")
})

it("keeps masks, tiles and film files on their originals, and copies nothing for a viewer who saves data", async () => {
  const masked = layer("b", { fills: [image("b", { recolor: { var: "text2" } })] })
  const view = doom.doomFromTree({
    theme: testTheme,
    slides: [{ children: [layer("a"), masked, layer("e")] }],
  }).doom
  const film = vi.spyOn(doom, "filmMedia").mockReturnValue([asset("e")])
  try {
    await show(view, 0, copy)
    await settle("A")
    expect(painted("abe")).toBe("Abe")
    expect(paint(asset("a"))?.slice(-1)).toBe("a")
    await close()
    wire = []
    connection.saveData = true
    await show(view, 0, copy)
    expect(painted("abe")).toBe("abe")
    expect(onTheWire()).toBe("")
  } finally {
    film.mockRestore()
  }
})

it("prints the photos on screen, small copies too while their originals are still coming", async () => {
  await show(deckOf(["ab"]), 0, copy)
  await settle("A", "B", "a")
  await act(async () => void window.dispatchEvent(new window.Event("beforeprint")))
  expect(painted("ab")).toBe("aB")
})
