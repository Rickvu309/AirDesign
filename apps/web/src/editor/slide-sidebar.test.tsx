import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { slideChangeAllowed } from "./slide-list/index"
import { SlideSidebar, thumbSize, type SlideStrip } from "./slide-list/index"
import { nodeId } from "@airdesign/doom"
import { stillDeck } from "./testing/doom-fixtures"
import { openedAs } from "@/lib/testing/opened-as"

const strip: SlideStrip = {
  count: 4,
  slideIds: [nodeId("n:1"), nodeId("n:2"), nodeId("n:3"), nodeId("n:4")],
  current: 2,
  onSelect: () => undefined,
  size: { w: 1920, h: 1080 },
  live: stillDeck,
  thumb: () => null,
}

function markup(over: Partial<SlideStrip> = {}): string {
  return renderToStaticMarkup(openedAs("deck", <SlideSidebar title="Deck" strip={{ ...strip, ...over }} />))
}

function tags(html: string, pattern: RegExp): string[] {
  return [...html.matchAll(pattern)].map((found) => found[0])
}

describe("grid view", () => {
  it("offers Grid view, not pressed, in the sidebar head", () => {
    const html = renderToStaticMarkup(
      openedAs("deck", <SlideSidebar title="Deck" strip={strip} onGrid={() => undefined} />),
    )
    const button = tags(html, /<button[^>]*aria-label="Grid view"[^>]*>/g)[0]
    expect(button).toContain('aria-pressed="false"')
    expect(html).not.toContain('aria-label="Slides view"')
    expect(markup()).not.toContain('aria-label="Grid view"')
  })
})

describe("slide list", () => {
  it("enables Add slide once the deck's first slide has painted", () => {
    const onAdd = () => undefined
    const add = (html: string) => tags(html, /<button[^>]*aria-label="Add slide"[^>]*>/g)[0]
    expect(add(markup({ count: 0, slideIds: [], onAdd }))).toMatch(/ disabled(?:=|[ >])/)
    expect(add(markup({ onAdd }))).not.toMatch(/ disabled(?:=|[ >])/)
  })

  it("is one named group, and each slide says its number and how many there are", () => {
    const html = markup()
    expect(html).toContain('role="group" aria-label="Slides"')
    const entries = tags(html, /<button[^>]*data-slide-entry="\d"[^>]*>/g)
    expect(entries.map((tag) => /aria-label="([^"]*)"/.exec(tag)?.[1])).toEqual([
      "Slide 1 of 4",
      "Slide 2 of 4",
      "Slide 3 of 4",
      "Slide 4 of 4",
    ])
  })

  it("is one tab stop: only the current slide takes Tab, and the other slides wait for the arrows", () => {
    const html = markup()
    const stops = tags(html, /<button[^>]*data-slide-entry[^>]*>/g)
    const reachable = stops.filter((tag) => tag.includes('tabindex="0"'))
    expect(reachable).toHaveLength(1)
    expect(reachable[0]).toContain('data-slide-entry="3"')
    expect(stops.filter((tag) => tag.includes('tabindex="-1"'))).toHaveLength(stops.length - 1)
  })

  it("keeps a polite status region ready to announce what a slide command did", () => {
    expect(markup()).toContain('role="status" aria-live="polite"')
  })

  it("paints the current slide number with the index role", () => {
    const html = markup()
    const entry = (number: string) => {
      const start = html.indexOf(`data-slide-entry="${number}"`)
      const next = html.indexOf("data-slide-entry=", start + 1)
      return html.slice(start, next === -1 ? undefined : next)
    }
    expect(entry("3")).toContain("text-index")
    expect(entry("1")).toContain("text-quiet")
    expect(entry("1")).not.toContain("text-index")
  })

  it("has no separate actions button on a slide", () => {
    const html = markup()
    expect(html).not.toContain("data-slide-actions")
    expect(html).not.toMatch(/aria-label="Slide \d+ actions"/)
  })
})

describe("way home", () => {
  it("links the mark to the deck home, named by where it goes", () => {
    const html = markup()
    expect(html).toMatch(/<a [^>]*href="\/"[^>]*aria-label="Go to your files"[^>]*>\s*<span data-hat="mark">\s*<svg/)
  })
})

describe("slide menu", () => {
  it("allows move up after the first slide, move down before the last, and delete only when another slide remains", () => {
    expect(slideChangeAllowed("up", 0, 4)).toBe(false)
    expect(slideChangeAllowed("down", 0, 4)).toBe(true)
    expect(slideChangeAllowed("down", 3, 4)).toBe(false)
    expect(slideChangeAllowed("up", 3, 4)).toBe(true)
    expect(slideChangeAllowed("up", 1, 4)).toBe(true)
    expect(slideChangeAllowed("down", 1, 4)).toBe(true)
    expect(slideChangeAllowed("remove", 0, 1)).toBe(false)
    expect(slideChangeAllowed("remove", 1, 4)).toBe(true)
    expect(slideChangeAllowed("clone", 0, 1)).toBe(true)
  })
})

describe("thumbnail size", () => {
  const row = (size: SlideStrip["size"]) => {
    const html = markup({ size, skipped: [true, false, false, false] })
    const style = (pattern: RegExp) => pattern.exec(html)?.[1]
    return {
      inset: style(/style="margin-inline:([^";]*)"/),
      mark: style(/data-slide-skip-cover="[^"]*" style="width:([^";]*)"/),
    }
  }

  it("keeps a deck's thumbnail as wide as the row and as tall as its shape", () => {
    expect(thumbSize(false, { w: 1920, h: 1080 })).toEqual({ slot: 197, width: 197, height: 111 })
    expect(thumbSize(true, { w: 1920, h: 1080 })).toEqual({ slot: 86, width: 86, height: 48 })
    expect(thumbSize(false, { w: 1440, h: 1080 })).toEqual({ slot: 197, width: 197, height: 148 })
    expect(thumbSize(true, { w: 1440, h: 1080 })).toEqual({ slot: 86, width: 86, height: 65 })
  })

  it("keeps a page's shape and draws it no taller than a 4:3 slide", () => {
    expect(thumbSize(false, { w: 1414, h: 2000 })).toEqual({ slot: 197, width: 104, height: 147 })
    expect(thumbSize(false, { w: 1080, h: 1080 })).toEqual({ slot: 197, width: 147, height: 147 })
    expect(thumbSize(false, { w: 1080, h: 1920 })).toEqual({ slot: 197, width: 83, height: 148 })
    expect(thumbSize(true, { w: 1414, h: 2000 })).toEqual({ slot: 86, width: 45, height: 64 })
    expect(thumbSize(true, { w: 1080, h: 1080 })).toEqual({ slot: 86, width: 64, height: 64 })
    expect(thumbSize(true, { w: 1080, h: 1920 })).toEqual({ slot: 86, width: 36, height: 64 })
  })

  it("centers a narrow page and its skipped mark in a row as wide as a deck's", () => {
    expect(row({ w: 1920, h: 1080 })).toEqual({ inset: "0", mark: "197px" })
    expect(row({ w: 1080, h: 1920 })).toEqual({ inset: "57px", mark: "197px" })
    expect(row({ w: 1080, h: 1080 })).toEqual({ inset: "25px", mark: "197px" })
    expect(row({ w: 1414, h: 2000 })).toEqual({ inset: "46.5px", mark: "197px" })
  })
})
