import { photoViewPath } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { logoCorpus, testTheme } from "@airdesign/doom/testing"
import { act, createElement } from "react"
import type { Root } from "react-dom/client"
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest"
import { smallCopy } from "./small-copies"
import { type AssetUrls, type SmallFirstSource, useSmallFirstUrls } from "./use-asset-urls"

const [one, two, three, four, five, six] = [..."abcdef"].map((letter) => letter.repeat(64)) as [
  string,
  string,
  string,
  string,
  string,
  string,
]
const box = { w: 100, h: 50 }

let createRoot: typeof import("react-dom/client").createRoot
let root: Root | undefined
let page: Window & typeof globalThis
let png: Uint8Array
let drawing: Uint8Array
let card: Uint8Array
let decodes: { readonly url: string; readonly done: () => void }[] = []
let revoked: string[] = []

beforeAll(async () => {
  const corpus = await logoCorpus()
  png = corpus.find((file) => file.name === "png-mark-1x1.png")!.bytes
  drawing = corpus.find((file) => file.name === "svg-gradient-art.svg")!.bytes
  card = png.slice()
  new DataView(card.buffer).setUint32(16, 512)
  new DataView(card.buffer).setUint32(20, 288)
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  page = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" }).window
  class Picture {
    src = ""
    decode() {
      return new Promise<void>((done) => decodes.push({ url: this.src, done }))
    }
  }
  for (const [key, value] of Object.entries({
    window: page,
    document: page.document,
    HTMLElement: page.HTMLElement,
    Element: page.Element,
    Node: page.Node,
    Image: Picture,
    IS_REACT_ACT_ENVIRONMENT: true,
  }))
    vi.stubGlobal(key, value)
  createRoot = (await import("react-dom/client")).createRoot
})

beforeEach(() => {
  decodes = []
  revoked = []
  vi.spyOn(URL, "revokeObjectURL").mockImplementation((url) => void revoked.push(url))
})

afterEach(async () => {
  if (root !== undefined) await act(async () => root?.unmount())
  root = undefined
  vi.restoreAllMocks()
})

afterAll(() => {
  page.close()
  vi.unstubAllGlobals()
})

function deckOf(...slides: readonly (readonly string[])[]) {
  const view = doom.doomFromTree({
    theme: testTheme,
    slides: slides.map((assets) => ({
      children: assets.map((asset) => ({ type: "shape", props: { fills: [{ kind: "image", asset, fit: "fill" }] } })),
    })),
  }).doom
  return { view, slides: doom.slidesOf(view).map((slide) => slide.id) }
}

function lab(held: readonly string[] = [], drawn: readonly string[] = []) {
  const originals = new Map<string, (bytes?: Uint8Array) => Promise<void>>()
  const copies = new Map<string, (bytes?: Uint8Array) => Promise<void>>()
  const views = new Map<string, (bytes?: Uint8Array) => Promise<void>>()
  const reads: string[] = []
  const asked: string[] = []
  const large: string[] = []
  let named = 0
  const answer =
    <Value>(done: (value: Value) => void) =>
    (value: Value) =>
      act(async () => {
        done(value)
        await new Promise((settled) => setTimeout(settled))
      })
  const source: SmallFirstSource = {
    read: async (_deck, assets, arrived, drawing) => {
      const found = new Map<string, Uint8Array>()
      for (const asset of assets) {
        reads.push(asset)
        const bytes = held.includes(asset)
          ? png
          : await new Promise<Uint8Array | undefined>((done) => originals.set(asset, answer(done) as never))
        if (bytes === undefined) continue
        if (drawn.includes(asset)) {
          drawing?.(asset)
          continue
        }
        found.set(asset, bytes)
        arrived?.(asset, bytes)
      }
      return found
    },
    url: () => `blob:${String((named += 1))}`,
    held: async () => new Set(held),
    small: (_deck, asset) => {
      asked.push(asset)
      return new Promise((done) => copies.set(asset, answer(done) as never))
    },
    view: (_deck, asset) => {
      large.push(asset)
      return new Promise((done) => views.set(asset, answer(done) as never))
    },
  }
  return { source, originals, copies, views, reads, asked, large }
}

async function open(made: ReturnType<typeof deckOf>, source: SmallFirstSource, painted: readonly string[]) {
  const urls = {} as { -readonly [Key in keyof AssetUrls]: AssetUrls[Key] }
  function Probe({ slide }: { readonly slide: doom.NodeId }) {
    Object.assign(urls, useSmallFirstUrls("deck", made.view, slide, source))
    for (const asset of painted) urls.paintUrl(asset, box)
    return null
  }
  const mount = createRoot(document.createElement("div"))
  root = mount
  const go = (at: number) => act(async () => mount.render(createElement(Probe, { slide: made.slides[at]! })))
  await go(0)
  return { urls, go }
}

it("paints the small copy until the original is decoded, and gives exports and tools only the original", async () => {
  const { source, originals, copies } = lab()
  const { urls } = await open(deckOf([one]), source, [one])
  expect(urls.paintUrl(one, box)).toBeUndefined()
  await copies.get(one)!(png)
  expect(urls.paintUrl(one, box)).toBe("blob:1")
  expect([urls.assetUrl(one), urls.paintUrl(one)]).toEqual([undefined, undefined])
  await originals.get(one)!(png)
  expect(urls.assetUrl(one)).toBe("blob:2")
  expect(urls.paintUrl(one)).toBe("blob:2")
  expect(urls.paintUrl(one, box)).toBe("blob:1")
  expect(decodes.map((each) => each.url)).toEqual(["blob:2"])
  expect(revoked).toEqual([])
  await act(async () => decodes[0]!.done())
  expect(urls.paintUrl(one, box)).toBe("blob:2")
  expect(revoked).toEqual(["blob:1"])
})

it("asks first for the slide on screen, and holds back all originals but one until its copies are in", async () => {
  const { source, originals, copies, reads, asked } = lab()
  const { urls, go } = await open(deckOf([one, two, three], [four], [five], [six]), source, [one, five, six])
  await go(2)
  expect(asked).toEqual([one, two, three])
  expect(reads).toEqual([one])
  await go(3)
  for (const asset of [one, two, three]) await copies.get(asset)!(png)
  expect(asked).toEqual([one, two, three, five, six])
  expect(reads).toEqual([one, six, two, three])
  await originals.get(one)!(png)
  expect(reads).toEqual([one, six, two, three, four])
  expect(urls.assetUrl(one)).toBeDefined()
})

it("asks for no copy of a picture this device holds", async () => {
  const { source, asked } = lab([one])
  const { urls } = await open(deckOf([one]), source, [one])
  expect(urls.assetUrl(one)).toBe("blob:1")
  expect(urls.paintUrl(one, box)).toBe("blob:1")
  expect(asked).toEqual([])
})

it("waits for the original when a copy is refused, late, or still a drawing", async () => {
  const { source, originals, copies } = lab()
  const { urls } = await open(deckOf([one, two, three]), source, [one, two, three])
  await originals.get(one)!(png)
  expect(urls.paintUrl(one, box)).toBe("blob:1")
  await copies.get(one)!(png)
  await copies.get(two)!()
  await copies.get(three)!(drawing)
  expect(urls.paintUrl(one, box)).toBe("blob:1")
  expect([urls.paintUrl(two, box), urls.paintUrl(three, box)]).toEqual([undefined, undefined])
  await originals.get(two)!(png)
  expect(urls.paintUrl(two, box)).toBe(urls.assetUrl(two))
  expect(decodes).toEqual([])
})

it("stays sharp when a copy arrives long after its original", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    const { source, originals, copies } = lab()
    const { urls } = await open(deckOf([one, two]), source, [one, two])
    await originals.get(one)!(png)
    await act(() => vi.advanceTimersByTimeAsync(10_000))
    await copies.get(one)!(png)
    expect(urls.assetUrl(one)).toBeDefined()
    expect(urls.paintUrl(one, box)).toBe(urls.assetUrl(one))
  } finally {
    vi.useRealTimers()
  }
})

it("asks for four copies at a time, a page of slides from its top, and a later wish before the rest", async () => {
  const { source, copies, asked } = lab()
  const seven = "7".repeat(64)
  const later = "8".repeat(64)
  const page = [two, three, four, five, six, seven]
  const { urls } = await open(deckOf([one], page, [later]), source, [one, ...page])
  await copies.get(one)!()
  expect(asked).toEqual([one, two, three, four, five])
  await act(async () => void urls.paintUrl(later, box))
  for (const asset of [two, three, four]) await copies.get(asset)!()
  expect(asked).toEqual([one, two, three, four, five, later, six, seven])
})

it("keeps the copy when the connection drops before the original, and swaps it once back online", async () => {
  const { source, originals, copies, asked } = lab()
  const { urls } = await open(deckOf([one, two]), source, [one, two])
  await copies.get(one)!(png)
  await copies.get(two)!()
  await originals.get(one)!()
  await originals.get(two)!()
  expect([urls.paintUrl(one, box), urls.assetUrl(one)]).toEqual(["blob:1", undefined])
  await act(async () => page.dispatchEvent(new page.Event("online")))
  expect(asked).toEqual([one, two, two])
  await copies.get(two)!(png)
  await originals.get(one)!(png)
  await act(async () => decodes[0]!.done())
  expect(urls.paintUrl(one, box)).toBe(urls.assetUrl(one))
  expect(urls.assetUrl(one)).toBeDefined()
})

it("lets go of every small copy when the deck closes", async () => {
  const { source, copies } = lab()
  await open(deckOf([one, two]), source, [one, two])
  await copies.get(one)!(png)
  await act(async () => root?.unmount())
  root = undefined
  expect(revoked).toEqual(["blob:1"])
  await copies.get(two)!(png)
  expect(revoked).toEqual(["blob:1"])
})

const slide = { w: 1920, h: 1080 }
const settle = () => act(() => new Promise((settled) => setTimeout(settled)))

it("paints a thumbnail from the server's small drawing and never asks for the large one", async () => {
  const { source, copies, large, asked } = lab([one, two], [one, two])
  const { urls } = await open(deckOf([one, two]), source, [])
  expect(asked).toEqual([one])
  const thumb = () => urls.thumbAt(197, slide)(one, slide)
  expect(thumb()).toBeUndefined()
  await copies.get(one)!(card)
  expect(thumb()).toBe("blob:1")
  expect(asked).toEqual([one, two])
  expect(large).toEqual([])
})

it("asks for the large drawing when a thumbnail outgrows the small one, and keeps the small one until it is decoded", async () => {
  const { source, copies, views, large } = lab([one], [one])
  const { urls } = await open(deckOf([one]), source, [])
  await copies.get(one)!(card)
  const near = () => urls.thumbAt(1400, slide)(one, { w: 1200, h: 675 })
  expect(near()).toBe("blob:1")
  await settle()
  expect(urls.thumbAt(1400, slide)(one, { w: 100, h: 56 })).toBe("blob:1")
  expect(large).toEqual([one])
  await views.get(one)!(card)
  expect(near()).toBe("blob:1")
  await act(async () => decodes[0]!.done())
  expect(near()).toBe("blob:2")
  expect(urls.thumbAt(197, slide)(one, slide)).toBe("blob:2")
  expect(large).toEqual([one])
})

it("paints the slide on screen from the large drawing, and gives a tool that asks nothing smaller", async () => {
  const { source, copies, views, large, asked } = lab([one, two], [one, two])
  const { urls } = await open(deckOf([one], [two]), source, [one])
  expect([asked, large]).toEqual([[one], []])
  await copies.get(one)!(card)
  expect([asked, large]).toEqual([[one], [one]])
  await views.get(one)!(card)
  expect(asked).toEqual([one, two])
  await copies.get(two)!(card)
  expect(urls.assetUrl(two)).toBeUndefined()
  await settle()
  expect(large).toEqual([one, two])
  await views.get(two)!(card)
  expect(urls.assetUrl(two)).toBe("blob:4")
})

it("asks for the large drawing at once when there is no small one", async () => {
  const { source, copies, large } = lab([one], [one])
  const { urls } = await open(deckOf([one]), source, [])
  await copies.get(one)!()
  expect(urls.thumbAt(197, slide)(one, slide)).toBeUndefined()
  await settle()
  expect(large).toEqual([one])
})

it("loads every drawing an export needs before it starts, and says when one did not come", async () => {
  const { source, copies, views, large } = lab([one, two, three], [one, two])
  const { urls } = await open(deckOf([one, two, three]), source, [])
  await copies.get(one)!(card)
  await copies.get(two)!(card)
  expect(urls.load([three])).toBeUndefined()
  const loaded = vi.fn()
  void urls.load([one, two, three])!.then(loaded)
  await settle()
  expect(large).toEqual([one, two])
  await views.get(one)!(card)
  expect(loaded).not.toHaveBeenCalled()
  await views.get(two)!()
  expect(loaded).toHaveBeenCalledWith(false)
  const again = vi.fn()
  void urls.load([one, two])!.then(again)
  await settle()
  await views.get(two)!(card)
  expect(again).toHaveBeenCalledWith(true)
  expect(urls.load([one, two])).toBeUndefined()
})

it("gives an export up after two minutes without a drawing, and counts again from each one that lands", async () => {
  const { source, copies, views } = lab([one, two], [one, two])
  const { urls } = await open(deckOf([one, two]), source, [])
  await copies.get(one)!(card)
  await copies.get(two)!(card)
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    const loaded = vi.fn()
    void urls.load([one, two])!.then(loaded)
    await act(() => vi.advanceTimersByTimeAsync(110_000))
    await views.get(one)!(card)
    await act(() => vi.advanceTimersByTimeAsync(110_000))
    expect(loaded).not.toHaveBeenCalled()
    await act(() => vi.advanceTimersByTimeAsync(20_000))
    expect(loaded).toHaveBeenCalledWith(false)
  } finally {
    vi.useRealTimers()
  }
})

it("keeps the small drawing when the large one fails, and asks again only once back online", async () => {
  const { source, copies, views, large } = lab([one], [one])
  const { urls } = await open(deckOf([one]), source, [one])
  await copies.get(one)!(card)
  await views.get(one)!()
  expect(urls.paintUrl(one, slide)).toBe("blob:1")
  expect(large).toEqual([one])
  await act(async () => page.dispatchEvent(new page.Event("online")))
  await settle()
  expect(large).toEqual([one, one])
  await views.get(one)!(card)
  await act(async () => decodes[0]!.done())
  expect(urls.paintUrl(one, slide)).toBe(urls.assetUrl(one))
})

it("reads a small answer and turns away a whole picture sent in its place", async () => {
  const answers = new Map([
    ["small", new Response(new Uint8Array([1, 2]), { headers: { "content-length": "2" } })],
    ["whole", new Response(new Uint8Array([1, 2]), { headers: { "content-length": "4000000" } })],
    ["unsized", new Response(new Uint8Array([1, 2]))],
    ["gone", new Response(null, { status: 404 })],
  ])
  const asked: unknown[] = []
  vi.stubGlobal("fetch", async (path: string) => {
    asked.push(path)
    const answer = answers.get(new URL(path, "http://localhost").searchParams.get("sha256")!)
    if (answer === undefined) throw new TypeError("offline")
    return answer
  })
  const read = await Promise.all(
    ["small", "whole", "unsized", "gone", "offline"].map((asset) => smallCopy("deck", asset)),
  )
  expect(read).toEqual([new Uint8Array([1, 2]), undefined, undefined, undefined, undefined])
  expect(asked[0]).toBe(photoViewPath("deck", "small", "card"))
})
