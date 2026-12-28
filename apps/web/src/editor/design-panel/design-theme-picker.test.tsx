import { styles } from "@airdesign/taste"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { designCopy } from "@/copy/design-copy"
import { ThemePicker } from "./design-theme-picker"
import { openedAs } from "@/lib/testing/opened-as"

const rowOf = (theme: (typeof styles)[number]["theme"]) =>
  renderToStaticMarkup(
    openedAs(
      "deck",
      <ThemePicker theme={theme} loading={false} onChoose={() => {}} values={undefined} onClearValues={() => {}} />,
    ),
  )

describe("the theme row", () => {
  it.each(styles.map((style) => [style.id, style] as const))("names a deck saved in %s by that theme", (_id, style) => {
    const row = rowOf(style.theme)
    expect(row).toContain(`title="${style.name}"`)
    expect(row.includes(designCopy.useTheme("House"))).toBe(style.id !== "house")
  })

  it("loads only the single heading title-weight face for the Aa swatch", async () => {
    const name = "jsdom"
    const { JSDOM } = (await import(name)) as {
      JSDOM: new (html: string, options?: object) => { window: Window & typeof globalThis }
    }
    const win = new JSDOM("<!doctype html><html><body></body></html>", {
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
    const fileUrls: string[] = []
    const faces = ["100", "200", "300", "400", "500", "600", "700", "800", "900"].flatMap((weight) => [
      { url: `/fonts/file?family=poppins&w=${weight}&s=normal`, style: "normal" as const, weight },
      { url: `/fonts/file?family=poppins&w=${weight}&s=italic`, style: "italic" as const, weight },
    ])
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes("/fonts/family")) return Response.json({ ok: true, family: "Poppins", faces })
      if (url.includes("/fonts/file")) {
        fileUrls.push(url)
        return new Response(new Uint8Array([1, 2, 3]))
      }
      return new Response(null, { status: 404 })
    })
    const host = win.document.createElement("div")
    win.document.body.appendChild(host)
    const root = createRoot(host)
    try {
      const base = styles[0]!.theme
      const theme = { ...base, fonts: { heading: "Poppins", body: "Lato" } }
      await act(async () => {
        root.render(
          openedAs(
            "deck",
            <ThemePicker
              theme={theme}
              loading={false}
              onChoose={() => {}}
              values={undefined}
              onClearValues={() => {}}
            />,
          ),
        )
      })
      await act(async () => {
        await Promise.resolve()
        await Promise.resolve()
      })
      expect(host.querySelector("[data-fonts-pending]")).toBeNull()
      expect(fileUrls).toHaveLength(1)
      expect(fileUrls[0]).toContain(`w=${String(theme.textStyles.title.weight)}&s=normal`)
      expect(added).toHaveLength(1)
    } finally {
      await act(async () => root.unmount())
      host.remove()
      vi.unstubAllGlobals()
    }
  })
})
