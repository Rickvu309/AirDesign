import { beforeAll, describe, expect, it, vi } from "vitest"
import { fontsFor } from "@airdesign/render"
import { servedFaces } from "./served-faces"

let JSDOMClass: new (html: string, options?: object) => { window: Window & typeof globalThis }

beforeAll(async () => {
  const name = "jsdom"
  const mod = (await import(name)) as { JSDOM: typeof JSDOMClass }
  JSDOMClass = mod.JSDOM
})

const eighteenFaces = ["100", "200", "300", "400", "500", "600", "700", "800", "900"].flatMap((weight) => [
  { url: `/fonts/file?family=poppins&w=${weight}&s=normal`, style: "normal" as const, weight },
  { url: `/fonts/file?family=poppins&w=${weight}&s=italic`, style: "italic" as const, weight },
])

describe("servedFaces", () => {
  it("fetches only the manifest JSON with zero font binary downloads and notifies subscribers", async () => {
    const win = new JSDOMClass("<!doctype html><html><body></body></html>", { url: "http://localhost/" }).window
    let added = 0
    Object.defineProperty(win.document, "fonts", {
      value: {
        add() {
          added += 1
        },
        delete() {},
      },
      configurable: true,
    })
    class MockFontFace {
      async load() {
        return this
      }
    }
    vi.stubGlobal("document", win.document)
    vi.stubGlobal("FontFace", MockFontFace)
    const manifestUrls: string[] = []
    const fileUrls: string[] = []
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes("/fonts/family")) {
        manifestUrls.push(url)
        return Response.json({ ok: true, family: "Poppins", faces: eighteenFaces })
      }
      if (url.includes("/fonts/file")) {
        fileUrls.push(url)
        return new Response(new Uint8Array([1, 2, 3]))
      }
      return new Response(null, { status: 404 })
    })
    try {
      const loader = fontsFor(win.document)!
      const arrived = new Promise<void>((resolve) => {
        const stop = loader.subscribe(() => {
          if (loader.facesReady("Poppins")) {
            stop()
            resolve()
          }
        })
      })
      expect(servedFaces("Poppins")).toBeUndefined()
      await arrived
      expect(servedFaces("Poppins")).toHaveLength(18)
      expect(manifestUrls).toHaveLength(1)
      expect(fileUrls).toHaveLength(0)
      expect(added).toBe(0)
      expect(loader.ready("Poppins")).toBe(false)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
