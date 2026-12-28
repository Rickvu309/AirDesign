import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { beforeAll, describe, expect, it, vi } from "vitest"
import type { PanelControl } from "@/design/panel"
import { TypographyControl } from "./typography"

let JSDOMClass: new (html: string, options?: object) => { window: Window & typeof globalThis }

beforeAll(async () => {
  const name = "jsdom"
  const mod = (await import(name)) as { JSDOM: typeof JSDOMClass }
  JSDOMClass = mod.JSDOM
})

const makeFaces = (family: string, weights: readonly string[]) =>
  weights.flatMap((weight) => [
    { url: `/fonts/file?family=${family.toLowerCase()}&w=${weight}&s=normal`, style: "normal" as const, weight },
    { url: `/fonts/file?family=${family.toLowerCase()}&w=${weight}&s=italic`, style: "italic" as const, weight },
  ])

function stubBrowser() {
  const win = new JSDOMClass("<!doctype html><html><body></body></html>", {
    url: "http://localhost/",
    pretendToBeVisual: true,
  }).window
  for (const [key, value] of Object.entries({
    window: win,
    document: win.document,
    HTMLElement: win.HTMLElement,
    SVGElement: win.SVGElement,
    Element: win.Element,
    Node: win.Node,
    MutationObserver: win.MutationObserver,
    getComputedStyle: win.getComputedStyle.bind(win),
    IS_REACT_ACT_ENVIRONMENT: true,
  })) {
    vi.stubGlobal(key, value)
  }
  const added: string[] = []
  Object.defineProperty(win.document, "fonts", {
    value: {
      add(face: { family: string }) {
        added.push(face.family)
      },
      delete() {},
    },
    configurable: true,
  })
  class MockFontFace {
    family: string
    constructor(family: string) {
      this.family = family
    }
    async load() {
      return this
    }
  }
  vi.stubGlobal("FontFace", MockFontFace)
  const manifestUrls: string[] = []
  const fileUrls: string[] = []
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.includes("/fonts/family")) {
      manifestUrls.push(url)
      const family = new URL(url, "http://localhost").searchParams.get("family") ?? "Poppins"
      const weights =
        family.toLowerCase() === "lato"
          ? ["100", "300", "400", "700", "900"]
          : ["100", "200", "300", "400", "500", "600", "700", "800", "900"]
      return Response.json({ ok: true, family, faces: makeFaces(family, weights) })
    }
    if (url.includes("/fonts/file")) {
      fileUrls.push(url)
      return new Response(new Uint8Array([1, 2, 3]))
    }
    return new Response(null, { status: 404 })
  })
  return { doc: win.document, added, manifestUrls, fileUrls }
}

const baseChoices = [
  {
    value: "title",
    label: "Title",
    font: "Poppins",
    detail: "44",
    appearance: { fontFamily: '"airdesign-font-poppins", sans-serif', fontSize: 15, fontWeight: 700 },
  },
  {
    value: "body",
    label: "Body",
    font: "Lato",
    detail: "18",
    appearance: { fontFamily: '"airdesign-font-lato", sans-serif', fontSize: 12, fontWeight: 400 },
  },
]

const emptyPalette = { templateColors: [], deck: [] }
const baseLook = { name: { show: "hidden" as const }, options: {}, form: "list" as const }

describe("TypographyControl", () => {
  it("loads only the single chosen face instead of every theme font family", async () => {
    const { doc, added, manifestUrls, fileUrls } = stubBrowser()
    const host = doc.createElement("div")
    doc.body.appendChild(host)
    const root = createRoot(host)
    try {
      const control: PanelControl = {
        trait: "text",
        field: "style",
        label: "Style",
        kind: "typography",
        look: baseLook,
        desc: { kind: "choice", options: ["title", "body"] },
        value: "title",
        mixed: false,
        inherited: false,
        reset: null,
        choices: baseChoices,
      }
      await act(async () => {
        root.render(createElement(TypographyControl, { control, palette: emptyPalette, onChange: () => {} }))
      })
      await act(async () => {
        await Promise.resolve()
        await Promise.resolve()
      })
      expect(host.querySelector("[data-fonts-pending]")).toBeNull()
      expect(manifestUrls).toHaveLength(1)
      expect(manifestUrls[0]).toContain("family=Poppins")
      expect(fileUrls).toHaveLength(1)
      expect(fileUrls[0]).toContain("w=700&s=normal")
      expect(added).toHaveLength(1)
    } finally {
      await act(async () => root.unmount())
      host.remove()
      vi.unstubAllGlobals()
    }
  })

  it("loads zero fonts when no preset style is chosen", async () => {
    const { doc, added, manifestUrls, fileUrls } = stubBrowser()
    const host = doc.createElement("div")
    doc.body.appendChild(host)
    const root = createRoot(host)
    try {
      const control: PanelControl = {
        trait: "text",
        field: "style",
        label: "Style",
        kind: "typography",
        look: baseLook,
        desc: { kind: "choice", options: ["title", "body"] },
        value: undefined,
        mixed: false,
        inherited: false,
        reset: null,
        choices: baseChoices,
      }
      await act(async () => {
        root.render(createElement(TypographyControl, { control, palette: emptyPalette, onChange: () => {} }))
      })
      expect(host.querySelector("[data-fonts-pending]")).toBeNull()
      expect(manifestUrls).toHaveLength(0)
      expect(fileUrls).toHaveLength(0)
      expect(added).toHaveLength(0)
    } finally {
      await act(async () => root.unmount())
      host.remove()
      vi.unstubAllGlobals()
    }
  })
})
