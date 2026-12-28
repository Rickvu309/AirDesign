import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { unzipSync } from "fflate"
import { createElement } from "react"
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest"

const counters = vi.hoisted(() => ({
  waitForDoomFonts: 0,
  fetch: 0,
  createImageBitmap: 0,
  styleSheetWalks: 0,
  raf: 0,
  createRoot: 0,
  unmount: 0,
}))

vi.mock("@airdesign/render", async (original) => {
  const actual = await original<typeof import("@airdesign/render")>()
  return {
    ...actual,
    waitForDoomFonts: async () => {
      counters.waitForDoomFonts += 1
      return true
    },
    installedFaces: () => [{ family: "Inter", weight: "100 900", style: "normal", url: "/fonts/inter.woff2" }],
    fetchServed: async () => new Response(new Blob([new Uint8Array(64)], { type: "font/woff2" }), { status: 200 }),
    DoomSlide: ({ slide, assetUrl }: { slide: string; assetUrl?: (asset: string) => string | undefined }) => {
      const logo = assetUrl?.("logo.png")
      const bg = assetUrl?.("bg.jpg")
      return createElement(
        "div",
        { "data-slide": slide, style: { fontFamily: "Inter, sans-serif", fontWeight: "400", fontStyle: "normal" } },
        logo === undefined ? null : createElement("img", { src: logo }),
        bg === undefined ? null : createElement("img", { src: bg }),
        createElement("span", null, `Slide ${slide}`),
      )
    },
  }
})

vi.mock("react-dom/client", async (original) => {
  const actual = await original<typeof import("react-dom/client")>()
  return {
    ...actual,
    createRoot: (container: Element | DocumentFragment) => {
      counters.createRoot += 1
      const root = actual.createRoot(container)
      return {
        render: root.render.bind(root),
        unmount: () => {
          counters.unmount += 1
          root.unmount()
        },
      }
    },
  }
})

const { pngDownload, slidePngs } = await import("./slide-pngs")

let closeDom = () => {}

function makeDeck(count: number) {
  const grown = doom.doomFromTree({
    theme: testTheme,
    slides: Array.from({ length: count }, () => ({ children: [] })),
  })
  return {
    view: grown.doom,
    slides: grown.slides.map((id, at) => ({ id, name: `Deck ${String(at + 1)}.png` })),
  }
}

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>")
  closeDom = () => window.close()

  Object.defineProperty(window.document, "styleSheets", {
    configurable: true,
    get() {
      counters.styleSheetWalks += 1
      return [{ cssRules: [{ cssText: ".slide{display:block}" }] }]
    },
  })

  Object.defineProperty(window.HTMLImageElement.prototype, "decode", {
    configurable: true,
    value: async () => undefined,
  })

  class FakeOffscreenCanvas {
    width: number
    height: number
    constructor(width: number, height: number) {
      this.width = width
      this.height = height
    }
    getContext() {
      return {
        fillStyle: "",
        fillRect() {},
        drawImage() {},
        getImageData() {
          return { data: new Uint8ClampedArray(4) }
        },
      }
    }
    async convertToBlob({ type }: { type?: string } = {}) {
      return new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], {
        type: type ?? "image/png",
      })
    }
  }

  class FakeImage {
    src = ""
    async decode() {}
  }

  class FakeFileReader {
    result: string | null = null
    onload: (() => void) | null = null
    onerror: (() => void) | null = null
    readAsDataURL(blob: Blob) {
      void blob.arrayBuffer().then((buffer) => {
        const base64 = btoa(String.fromCharCode(...new Uint8Array(buffer)))
        this.result = `data:${blob.type || "application/octet-stream"};base64,${base64}`
        this.onload?.()
      })
    }
  }

  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    XMLSerializer: window.XMLSerializer,
    CSSFontFaceRule: class FakeCSSFontFaceRule {},
    FileReader: FakeFileReader,
    Image: FakeImage,
    OffscreenCanvas: FakeOffscreenCanvas,
    requestAnimationFrame: (callback: FrameRequestCallback) => {
      counters.raf += 1
      return setTimeout(() => callback(0), 0)
    },
    cancelAnimationFrame: (id: number) => clearTimeout(id),
    createImageBitmap: async () => {
      counters.createImageBitmap += 1
      return { width: 4000, height: 3000, close() {} }
    },
    fetch: async () => {
      counters.fetch += 1
      return new Response(new Blob([new Uint8Array([1, 2, 3, 4])], { type: "image/png" }), { status: 200 })
    },
  }))
    vi.stubGlobal(key, value)
})

beforeEach(() => {
  counters.waitForDoomFonts = 0
  counters.fetch = 0
  counters.createImageBitmap = 0
  counters.styleSheetWalks = 0
  counters.raf = 0
  counters.createRoot = 0
  counters.unmount = 0
})

afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 20))
  closeDom()
  vi.unstubAllGlobals()
})

it("caches shared images, stylesheets, fonts and offscreen React root across slides while reporting progress", async () => {
  const { view, slides } = makeDeck(8)
  const assets: Record<string, string> = {
    "logo.png": "blob:https://airdesign.test/logo",
    "bg.jpg": "blob:https://airdesign.test/bg",
  }
  const updates: { done: number; total: number }[] = []
  const files = await slidePngs(
    view,
    slides,
    (asset) => assets[asset],
    new AbortController().signal,
    (progress) => updates.push(progress),
  )

  expect(Array.isArray(files)).toBe(true)
  if (!Array.isArray(files)) return
  expect(files).toHaveLength(8)
  expect(updates).toEqual(Array.from({ length: 8 }, (_, at) => ({ done: at + 1, total: 8 })))
  expect(counters.waitForDoomFonts).toBe(1)
  expect(counters.fetch).toBe(2)
  expect(counters.createImageBitmap).toBe(2)
  expect(counters.styleSheetWalks).toBe(1)
  expect(counters.createRoot).toBe(1)
  expect(counters.unmount).toBe(1)
  expect(counters.raf).toBeLessThanOrEqual(10)
  expect(document.body.children).toHaveLength(0)
})

it("stops mid-export on abort and cleans up the offscreen host", async () => {
  const { view, slides } = makeDeck(6)
  const controller = new AbortController()
  const updates: { done: number; total: number }[] = []

  await expect(
    slidePngs(
      view,
      slides,
      () => undefined,
      controller.signal,
      (progress) => {
        updates.push(progress)
        if (progress.done === 2) controller.abort()
      },
    ),
  ).rejects.toThrow()

  expect(updates).toEqual([
    { done: 1, total: 6 },
    { done: 2, total: 6 },
  ])
  expect(counters.createRoot).toBe(1)
  expect(counters.unmount).toBe(1)
  expect(document.body.children).toHaveLength(0)
})

it("packs multiple PNGs into a valid uncompressed ZIP asynchronously and returns a single PNG directly", async () => {
  const first = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4])
  const second = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 5, 6, 7, 8, 9])

  const single = await pngDownload("Plan", "deck", [{ name: "Plan 1.png", bytes: first }])
  expect(single.name).toBe("Plan 1.png")
  expect(single.blob.type).toBe("image/png")
  expect(new Uint8Array(await single.blob.arrayBuffer())).toEqual(first)

  const packed = await pngDownload("Plan", "deck", [
    { name: "Plan 1.png", bytes: first },
    { name: "Plan 2.png", bytes: second },
  ])
  expect(packed.name).toBe("Plan.zip")
  expect(packed.blob.type).toBe("application/zip")
  const zipBytes = new Uint8Array(await packed.blob.arrayBuffer())
  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength)
  expect(view.getUint32(0, true)).toBe(0x04034b50)
  expect(view.getUint32(18, true)).toBe(first.length)

  const unzipped = unzipSync(zipBytes)
  expect(Object.keys(unzipped)).toEqual(["Plan 1.png", "Plan 2.png"])
  expect(unzipped["Plan 1.png"]).toEqual(first)
  expect(unzipped["Plan 2.png"]).toEqual(second)
})

it("rejects pngDownload when aborted before zipping", async () => {
  const controller = new AbortController()
  controller.abort(new Error("cancelled"))
  await expect(
    pngDownload(
      "Plan",
      "deck",
      [
        { name: "Plan 1.png", bytes: new Uint8Array([1]) },
        { name: "Plan 2.png", bytes: new Uint8Array([2]) },
      ],
      controller.signal,
    ),
  ).rejects.toThrow("cancelled")
})
