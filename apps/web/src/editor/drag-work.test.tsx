import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { memoryDoomRemote, memoryStorage } from "@airdesign/live"
import { Profiler, act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterAll, beforeAll, expect, it, vi } from "vitest"

const calls = vi.hoisted(() => {
  const counts = new Map<string, number>()
  const counted = <F extends (...args: never[]) => unknown>(name: string, fn: F): F =>
    ((...args: Parameters<F>) => {
      counts.set(name, (counts.get(name) ?? 0) + 1)
      return fn(...args)
    }) as F
  const wrapped = (prefix: string, module: Record<string, unknown>) =>
    Object.fromEntries(
      Object.entries(module).map(([name, value]) => [
        name,
        typeof value === "function" && !/^class\b/.test(Function.prototype.toString.call(value))
          ? counted(`${prefix}${name}`, value as (...args: never[]) => unknown)
          : value,
      ]),
    )
  return { counts, counted, wrapped }
})

vi.mock("@airdesign/doom", async (actual) => calls.wrapped("doom.", await actual<Record<string, unknown>>()))
vi.mock("@airdesign/render", async (actual) => calls.wrapped("render.", await actual<Record<string, unknown>>()))

const deck = "drag-work"
const box = (x: number) => ({ x, y: 40, w: 200, h: 120, rotation: 0, flipH: false, flipV: false })
const shape = (x: number) =>
  ({
    type: "shape",
    props: {
      box: box(x),
      geometry: { kind: "preset", name: "rect" },
      fills: [{ kind: "solid", color: { var: "accent1" } }],
    },
  }) as const
const grown = doom.doomFromTree({
  theme: testTheme,
  slides: Array.from({ length: 40 }, () => ({ children: [shape(40), shape(400)] })),
})

type Fiber = {
  readonly tag: number
  readonly type: unknown
  readonly flags: number
  readonly child: Fiber | null
  readonly sibling: Fiber | null
  readonly alternate: Fiber | null
}

const functionTag = 0
const forwardRefTag = 11
const simpleMemoTag = 15
const performedWork = 1

function nameOf(fiber: Fiber): string {
  if ((fiber.tag === functionTag || fiber.tag === simpleMemoTag) && typeof fiber.type === "function")
    return fiber.type.name
  if (fiber.tag === forwardRefTag && typeof fiber.type === "object" && fiber.type !== null) {
    const inner = (fiber.type as { render?: { name?: string } }).render
    return inner?.name ?? ""
  }
  return ""
}

function counted(fiber: Fiber, renders: Map<string, number>): void {
  const name = nameOf(fiber)
  const rendered = fiber.alternate === null || (fiber.flags & performedWork) !== 0
  if (name !== "" && rendered) renders.set(name, (renders.get(name) ?? 0) + 1)
  if (fiber.alternate !== null && fiber.child === fiber.alternate.child) return
  for (let child = fiber.child; child !== null; child = child.sibling) counted(child, renders)
}

let browser: Window & typeof globalThis
let host: HTMLDivElement
let root: Root | undefined
let renders = new Map<string, number>()

function rootFiber(): Fiber {
  const key = Object.keys(host).find((name) => name.startsWith("__reactContainer$")) ?? ""
  return (host as unknown as Record<string, { stateNode: { current: Fiber } }>)[key]!.stateNode.current
}

async function settle() {
  for (let round = 0; round < 10; round += 1) await act(async () => new Promise((done) => setTimeout(done, 5)))
}

type Work = { readonly renders: Record<string, number>; readonly calls: Record<string, number> }

const sorted = (counts: Map<string, number>) =>
  Object.fromEntries([...counts].filter(([, count]) => count > 0).sort(([a], [b]) => a.localeCompare(b)))

async function workOf(event: () => void): Promise<Work> {
  renders = new Map()
  calls.counts.clear()
  await act(async () => event())
  await settle()
  return { renders: sorted(renders), calls: sorted(calls.counts) }
}

function pointer(type: string, at: { readonly x: number; readonly y: number }, buttons = 1) {
  const stage = host.querySelector("[data-canvas-stage]")!
  stage.dispatchEvent(
    new browser.MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons, clientX: at.x, clientY: at.y }),
  )
}

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: object) => { window: Window & typeof globalThis }
  }
  browser = new JSDOM("<!doctype html><html><body></body></html>", {
    url: `http://localhost/s/${deck}`,
    pretendToBeVisual: true,
  }).window
  Object.defineProperties(browser.HTMLElement.prototype, {
    clientWidth: { configurable: true, get: () => 900 },
    clientHeight: { configurable: true, get: () => 700 },
    offsetWidth: { configurable: true, get: () => 900 },
    offsetHeight: { configurable: true, get: () => 700 },
    scrollIntoView: { value: () => undefined },
    scrollTo: { value: () => undefined },
    setPointerCapture: { value: () => undefined },
    hasPointerCapture: { value: () => false },
    releasePointerCapture: { value: () => undefined },
  })
  Object.defineProperty(browser.Element.prototype, "animate", {
    value: () => ({ finished: Promise.resolve(), cancel() {}, finish() {}, addEventListener() {} }),
  })
  Object.defineProperty(browser, "matchMedia", {
    value: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  })
  for (const [key, value] of Object.entries({
    window: browser,
    location: browser.location,
    history: browser.history,
    navigator: browser.navigator,
    document: browser.document,
    localStorage: browser.localStorage,
    sessionStorage: browser.sessionStorage,
    HTMLElement: browser.HTMLElement,
    HTMLInputElement: browser.HTMLInputElement,
    HTMLTextAreaElement: browser.HTMLTextAreaElement,
    HTMLButtonElement: browser.HTMLButtonElement,
    SVGElement: browser.SVGElement,
    Element: browser.Element,
    Node: browser.Node,
    Text: browser.Text,
    KeyboardEvent: browser.KeyboardEvent,
    MouseEvent: browser.MouseEvent,
    PointerEvent: browser.MouseEvent,
    FocusEvent: browser.FocusEvent,
    MutationObserver: browser.MutationObserver,
    NodeFilter: browser.NodeFilter,
    DOMRect: browser.DOMRect,
    getComputedStyle: browser.getComputedStyle.bind(browser),
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    IntersectionObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    IS_REACT_ACT_ENVIRONMENT: true,
    requestAnimationFrame: (paint: FrameRequestCallback) => setTimeout(() => paint(performance.now()), 0),
    cancelAnimationFrame: (handle: number) => clearTimeout(handle),
  }))
    vi.stubGlobal(key, value)
})

afterAll(async () => {
  await act(async () => root?.unmount())
  vi.unstubAllGlobals()
  browser.close()
})

it("previews each move of a drag on a 40-slide deck with one view and one resolve, and rebases once on a catch-up", async () => {
  const remote = memoryDoomRemote(grown.edit)
  expect((await remote.create({ deck })).ok).toBe(true)
  const { Editor } = await import("./editor")
  host = browser.document.createElement("div")
  browser.document.body.append(host)
  const shown = createRoot(host)
  root = shown
  await workOf(() =>
    shown.render(
      <Profiler id="editor" onRender={() => counted(rootFiber(), renders)}>
        <Editor id={deck} open={{ remote, storage: memoryStorage() }} start={{ panel: "design" }} />
      </Profiler>,
    ),
  )
  const paper = host.querySelector<HTMLElement>("[data-slide-box]")!.parentElement!
  const scale = Number.parseFloat(paper.style.width) / doom.deckOf(grown.doom).size.w
  const at = (x: number, y: number) => ({ x: x * scale, y: y * scale })
  const [first] = doom.slidesOf(grown.doom)
  const [dragged] = doom.childrenOf(grown.doom, first!.id)
  await workOf(() => pointer("pointerdown", at(140, 100)))
  await workOf(() => pointer("pointerup", at(140, 100), 0))
  await workOf(() => pointer("pointerdown", at(140, 100)))
  const moved = (step: number) => workOf(() => pointer("pointermove", at(140 + step * 50, 100 + step * 20)))
  const moves: Work[] = []
  for (let step = 1; step <= 6; step += 1) moves.push(await moved(step))
  const caughtUp = await workOf(() =>
    remote.edit({
      deck,
      edit: {
        once: "agent-grows",
        author: { kind: "agent", id: "aira", run: "r1" },
        phase: "start",
        writes: [{ node: dragged!.id, prop: "box", value: { ...box(40), w: 300 } }],
      },
    }),
  )
  const afterCatchUp = [await moved(7), await moved(8)]
  const dropped = await workOf(() => pointer("pointerup", at(140 + 8 * 50, 100 + 8 * 20), 0))
  const opened = await remote.open({ deck })
  const landed = opened.ok ? doom.propOf(opened.fold.nodes.get(dragged!.id), "box") : undefined

  const perMove = (work: Work) => ({
    Editing: work.renders.Editing ?? 0,
    DoomCanvas: work.renders.DoomCanvas ?? 0,
    SlideItem: work.renders.SlideItem ?? 0,
    DesignPanel: work.renders.DesignPanel ?? 0,
    viewOf: work.calls["doom.viewOf"] ?? 0,
    resolveSlide: work.calls["doom.resolveSlide"] ?? 0,
    applyEdit: work.calls["doom.applyEdit"] ?? 0,
    land: work.calls["doom.land"] ?? 0,
    duplicateWrites: work.calls["doom.duplicateWrites"] ?? 0,
    useSlideViews: work.calls["render.useSlideViews"] ?? 0,
  })
  const preview = {
    Editing: 0,
    DoomCanvas: 1,
    SlideItem: 0,
    DesignPanel: 0,
    viewOf: 1,
    resolveSlide: 1,
    applyEdit: 0,
    land: 0,
    duplicateWrites: 0,
    useSlideViews: 0,
  }
  expect([...moves, ...afterCatchUp].map(perMove)).toEqual([
    ...moves.map(() => preview),
    { ...preview, resolveSlide: 2 },
    preview,
  ])
  const [, steady, ...rest] = moves
  for (const each of rest) expect(each.calls).toEqual(steady!.calls)
  expect(caughtUp.calls["doom.applyEdit"]).toBe(1)
  expect(dropped.calls["doom.applyEdit"]).toBe(1)
  expect(landed).toMatchObject({ w: 300, h: 120 })
  expect(landed?.x).toBeGreaterThan(40)
}, 60_000)
