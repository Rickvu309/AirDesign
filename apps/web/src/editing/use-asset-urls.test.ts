import * as doom from "@airdesign/doom"
import { logoCorpus, testTheme } from "@airdesign/doom/testing"
import { act, createElement, useCallback } from "react"
import type { Root } from "react-dom/client"
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest"
import { mediaUrl, useAssetUrls, type AssetSource } from "./use-asset-urls"
import { useHeldFigures } from "./use-held-figures"

type Buffers = { resolveObjectURL(url: string): Blob | undefined }

it("names each picture's type on the address the canvas and the design panel paint it from", async () => {
  const bufferName = "node:buffer"
  const { resolveObjectURL } = (await import(bufferName)) as Buffers
  const corpus = await logoCorpus()
  const typeOf = (name: string) => {
    const url = mediaUrl(corpus.find((file) => file.name === name)!.bytes)
    if (url === null) return null
    const type = resolveObjectURL(url)?.type
    URL.revokeObjectURL(url)
    return type
  }
  expect(typeOf("svg-gradient-art.svg")).toBe("image/svg+xml")
  expect(typeOf("webp-vp8.webp")).toBe("image/webp")
  expect(typeOf("png-mark-1x1.png")).toBe("image/png")
  expect(typeOf("jpeg-white-box.jpg")).toBe("image/jpeg")
})

let createRoot: typeof import("react-dom/client").createRoot
let root: Root | undefined
let close = () => {}

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" })
  close = () => window.close()
  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  }))
    vi.stubGlobal(key, value)
  createRoot = (await import("react-dom/client")).createRoot
})

afterEach(async () => {
  if (root !== undefined) await act(async () => root?.unmount())
  root = undefined
  vi.useRealTimers()
})

afterAll(() => {
  close()
  vi.unstubAllGlobals()
})

const first = "a".repeat(64)
const second = "b".repeat(64)

function pictured(...assets: readonly string[]): doom.Doom {
  return doom.doomFromTree({
    theme: testTheme,
    slides: [
      {
        children: assets.map((asset) => ({ type: "shape", props: { fills: [{ kind: "image", asset, fit: "fill" }] } })),
      },
    ],
  }).doom
}

async function show(view: doom.Doom, source: AssetSource) {
  const shown = { assetUrl: (_asset: string): string | undefined => undefined }
  function Probe({ view }: { readonly view: doom.Doom }) {
    shown.assetUrl = useAssetUrls("deck", view, source).assetUrl
    return null
  }
  const mount = createRoot(document.createElement("div"))
  root = mount
  await act(async () => mount.render(createElement(Probe, { view })))
  return {
    shown,
    edit: (next: doom.Doom) => act(async () => mount.render(createElement(Probe, { view: next }))),
  }
}

it("asks again for a missing picture when the device comes back online or after a while, never on each edit", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] })
  const asked: (readonly string[])[] = []
  const source: AssetSource = {
    read: async (_deck, hashes) => {
      asked.push(hashes)
      return new Map()
    },
    url: () => "blob:never",
  }
  const opened = await show(pictured(first), source)
  await opened.edit(pictured(first))
  await opened.edit(pictured(first))
  expect(asked).toEqual([[first]])
  await act(async () => window.dispatchEvent(new window.Event("online")))
  expect(asked).toEqual([[first], [first]])
  await act(async () => vi.advanceTimersByTime(30_000))
  expect(asked).toEqual([[first], [first], [first]])
})

it("asks at once for a refused picture that an undo brings back or that a hidden layer shows again", async () => {
  const asked: (readonly string[])[] = []
  const source: AssetSource = {
    read: async (_deck, hashes) => {
      asked.push(hashes)
      return new Map()
    },
    url: () => "blob:never",
  }
  const opened = await show(pictured(first), source)
  await opened.edit(pictured(second))
  expect(asked).toEqual([[first], [second]])
  await opened.edit(pictured(first))
  expect(asked).toEqual([[first], [second], [first]])
  const hidden = pictured(first)
  for (const node of hidden.nodes.values())
    if (node.type === "shape") (hidden.nodes as Map<doom.NodeId, doom.Node>).set(node.id, { ...node, hidden: true })
  await opened.edit(hidden)
  expect(asked).toHaveLength(3)
  await opened.edit(pictured(first))
  expect(asked).toEqual([[first], [second], [first], [first]])
})

it("shows each picture as it arrives, before the rest have loaded", async () => {
  const png = (await logoCorpus()).find((file) => file.name === "png-mark-1x1.png")!.bytes
  const source: AssetSource = {
    read: (_deck, _hashes, arrived) => {
      arrived?.(first, png)
      return new Promise(() => {})
    },
    url: () => "blob:first",
  }
  const opened = await show(pictured(first, second), source)
  expect(opened.shown.assetUrl(first)).toBe("blob:first")
  expect(opened.shown.assetUrl(second)).toBeUndefined()
})

it("keeps painting a figure's last picture until its new one arrives, and never holds a placed photo", async () => {
  const slideOf = (figure: string, photo: string) => {
    const image = (asset: string) => ({
      type: "shape" as const,
      props: { fills: [{ kind: "image", asset, fit: "fill" }] },
    })
    const drawn = {
      type: "frame" as const,
      props: { origin: { block: "figure", props: {} } },
      children: [image(figure)],
    }
    return doom.doomFromTree({ theme: testTheme, slides: [{ children: [drawn, image(photo)] }] } as never).doom
  }
  const [turned, swapped] = ["c".repeat(64), "d".repeat(64)]
  const urls = new Map([
    [first, "blob:figure"],
    [second, "blob:photo"],
  ])
  const painted = { url: (_asset: string): string | undefined => undefined }
  function Probe(props: { readonly view: doom.Doom; readonly known: ReadonlyMap<string, string> }) {
    painted.url = useHeldFigures(
      props.view,
      useCallback((asset: string) => props.known.get(asset), [props.known]),
    )
    return null
  }
  const mount = createRoot(document.createElement("div"))
  root = mount
  const paint = (view: doom.Doom, known: ReadonlyMap<string, string>) =>
    act(async () => mount.render(createElement(Probe, { view, known })))
  await paint(slideOf(first, second), urls)
  const next = slideOf(turned, swapped)
  await paint(next, urls)
  expect(painted.url(turned)).toBe("blob:figure")
  expect(painted.url(swapped)).toBeUndefined()
  await paint(next, new Map([...urls, [turned, "blob:turned"]]))
  expect(painted.url(turned)).toBe("blob:turned")
})
