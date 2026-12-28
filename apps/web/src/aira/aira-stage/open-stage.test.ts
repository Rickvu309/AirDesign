import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest"
import { openStage } from "./open-stage"
import type { Scene } from "./scene"

const home: Scene = { mood: "home", requests: 0, opening: "", asked: "", draft: "", rows: [] }
const words = "Add a chart about revenue"
const sent: Partial<Scene> = { mood: "think", requests: 1, opening: words, asked: words, draft: "" }
const rows = (state: Scene["rows"][number]["state"]): Scene["rows"] => [{ key: "a", state }]

const frames = new Map<number, FrameRequestCallback>()
let clock = 0
let ids = 0
let mostAtOnce = 0

function play(seconds: number) {
  const end = clock + seconds * 1000
  let shown = 0
  while (clock < end) {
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

function place<Kind extends HTMLElement>(element: Kind, x: number, y: number, width: number, height: number) {
  element.getBoundingClientRect = () => ({
    x,
    y,
    left: x,
    top: y,
    right: x + width,
    bottom: y + height,
    width,
    height,
    toJSON: () => "",
  })
  return element
}

function open(quiet = false, lineHeight = "20px") {
  const canvas = document.createElement("canvas")
  const moves: number[] = []
  const paper = {
    fillStyle: "black",
    measureText: (text: string) => ({ width: text.length * 7 }),
    translate: (x: number, y: number) => moves.push(x, y),
  }
  const pen = new Proxy(paper, { get: (target, key) => Reflect.get(target, key) ?? (() => undefined) })
  Reflect.set(canvas, "getContext", () => pen)
  const panel = place(document.createElement("div"), 0, 0, 360, 600)
  const box = place(document.createElement("div"), 12, 540, 336, 48)
  const field = place(document.createElement("textarea"), 24, 548, 250, 32)
  const slot = place(document.createElement("span"), 160, 60, 40, 40)
  box.dataset["slot"] = "prompt-input"
  slot.dataset["airaHome"] = ""
  Object.assign(field.style, { lineHeight, fontSize: "16px", paddingBottom: "6px" })
  box.append(field)
  panel.append(slot, box)
  document.body.append(panel)
  let scene = home
  const stage = openStage(canvas, panel, scene, () => quiet)
  if (stage === undefined) throw new Error("the stage did not open")
  const show = (change: Partial<Scene>) => {
    scene = { ...scene, ...change }
    if (scene.requests > 0) slot.remove()
    stage.show(scene)
  }
  return { stage, show, box, moves }
}

function upToTheSlide() {
  const at = open()
  play(3)
  at.show({ draft: words })
  play(1)
  at.show(sent)
  play(3)
  at.show({ mood: "work", rows: rows("planned") })
  play(6)
  return at
}

let page: Window & typeof globalThis

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string) => { window: Window & typeof globalThis }
  }
  page = new JSDOM("<!doctype html><html><body></body></html>").window
})

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal("window", globalThis)
  vi.stubGlobal("document", page.document)
  vi.stubGlobal("Element", page.Element)
  vi.stubGlobal("getComputedStyle", page.getComputedStyle.bind(page))
  vi.stubGlobal("devicePixelRatio", 1)
  vi.stubGlobal("Path2D", class {})
  vi.stubGlobal("requestAnimationFrame", (each: FrameRequestCallback) => {
    frames.set(++ids, each)
    return ids
  })
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id))
  mostAtOnce = 0
})

afterEach(() => {
  frames.clear()
  document.body.replaceChildren()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test("a send and a build run on one frame callback at a time", () => {
  upToTheSlide()
  expect(mostAtOnce).toBe(1)
})

test("Aira stays in place after a send from a box that leaves its line height to the browser", () => {
  const { show, moves } = open(false, "normal")
  play(3)
  show({ draft: words })
  play(1)
  show(sent)
  play(3)
  expect(moves.length).toBeGreaterThan(0)
  expect(moves.filter((each) => !Number.isFinite(each))).toEqual([])
})

test("closing in the middle of an act leaves no frame and no cut in the box", () => {
  const { stage, show, box } = open()
  play(3)
  show({ draft: words })
  play(1)
  show(sent)
  play(0.6)
  stage.close()
  expect(play(2)).toBe(0)
  expect(box.style.clipPath).toBe("")
})

test("typing into the last bow puts the slides away and comes to rest", () => {
  const { show } = upToTheSlide()
  show({ mood: "done", rows: rows("done") })
  play(0.3)
  show({ draft: "Next" })
  play(6)
  expect(play(3)).toBe(0)
})

test("the hands come to rest after the wave on the welcome screen", () => {
  open()
  expect(play(1)).toBeGreaterThan(0)
  play(5)
  expect(play(3)).toBe(0)
})

test("reduced motion asks for no frame in any state", () => {
  const { show } = open(true)
  show({ draft: words })
  show(sent)
  show({ mood: "work", rows: rows("planned") })
  show({ mood: "done", rows: rows("done") })
  expect(play(2)).toBe(0)
})
