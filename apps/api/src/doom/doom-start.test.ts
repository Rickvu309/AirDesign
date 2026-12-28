import { productDefaults } from "@airdesign/catalog"
import { newDeckTheme, productFormats } from "@airdesign/taste"
import * as doom from "@airdesign/doom"
import { compileIntents, starts, testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"
import { startEdit, startIds } from "./doom-start.js"
import { placement } from "@airdesign/doom/testing"

const lightness = (color: string) =>
  [1, 3, 5].reduce((sum, at) => sum + Number.parseInt(color.slice(at, at + 2), 16), 0)

const written = (node: doom.NodeId, prop: string) =>
  startEdit().writes.find((write) => write.node === node && write.prop === prop)?.value as never

describe("a new deck's title slide", () => {
  const theme = written(startIds.deck, "theme") as doom.Theme
  const text = written(startIds.title, "text") as doom.Text
  const box = written(startIds.title, "box") as doom.Box

  it("sets the title in the theme's display style at the side margin, resting on the slide's middle line", () => {
    expect(text.style).toBe("display")
    expect(text.alignV).toBe("bottom")
    expect(box).toMatchObject({ x: 120, w: 1680 })
    expect(box.y + box.h).toBe(540)
  })

  it("puts the subtitle placeholder one group gap under the title, smaller and in a lighter colour than the title", () => {
    const subtitle = written(startIds.subtitle, "text") as doom.Text
    const under = written(startIds.subtitle, "box") as doom.Box
    expect(written(startIds.subtitle, "role")).toBe("subtitle")
    expect(subtitle.chars).toBe(starts.subtitle.chars)
    expect(under.y - (box.y + box.h)).toBe(24)
    expect(theme.textStyles[subtitle.style].size).toBeLessThan(theme.textStyles[text.style].size)
    expect(text.spans).toEqual([])
    expect(subtitle.spans).toEqual([{ end: subtitle.chars.length, color: { var: "text2" } }])
    expect(lightness(theme.colors.text2)).toBeGreaterThan(lightness(theme.colors.text))
  })

  it("takes the slide type scale for its text styles, so a person's Text tool and agent edits share it", () => {
    expect(theme.textStyles).toEqual(newDeckTheme.textStyles)
    for (const style of Object.values(theme.textStyles)) expect(style.size).toBeGreaterThanOrEqual(24)
    expect(theme.textStyles.title.size).toBe(56)
  })

  it("takes the default theme's effect styles, so glow is a drop shadow with no offset, never a blur of the layer", () => {
    expect(theme.effectStyles).toEqual(testTheme.effectStyles)
  })
})

describe("an agent's title on a new deck's first slide", () => {
  it("replaces the Untitled placeholder and adds no second title", () => {
    const author = { kind: "agent", id: "aira", run: "r" } as const
    const opened = doom.applyEdit(doom.emptyDoom, { ...startEdit(), rev: doom.rev(1) })
    if (doom.isRefusal(opened)) throw new Error(JSON.stringify(opened))
    const started = doom.applyEdit(opened, { once: "begin", author, writes: [], phase: "start", rev: doom.rev(2) })
    if (doom.isRefusal(started)) throw new Error(JSON.stringify(started))
    let count = 0
    const compiled = compileIntents(
      started,
      [{ op: "insert", kind: "text", parent: startIds.slide, text: "Q3 board update", textStyle: "title" }],
      { placement, starts, author, once: "fill", mint: () => doom.nodeId(`a:${(count += 1)}`) },
    )
    if ("refused" in compiled) throw new Error(JSON.stringify(compiled))
    const landed = doom.applyEdit(started, { ...compiled.edit, rev: doom.rev(3) })
    if (doom.isRefusal(landed)) throw new Error(JSON.stringify(landed))
    const onSlide = [...landed.nodes.values()].filter(
      (node) => (node as { parent?: { id: string } }).parent?.id === startIds.slide,
    )
    expect(onSlide).toHaveLength(2)
    expect((landed.nodes.get(startIds.title) as { text?: doom.Text }).text).toMatchObject({
      chars: "Q3 board update",
      style: "display",
    })
  })
})

describe("a new deck in the standard format", () => {
  const writes = startEdit({ format: "standard" }).writes
  const value = (node: doom.NodeId, prop: string) =>
    writes.find((write) => write.node === node && write.prop === prop)?.value as never

  it("is 1440 by 1080, with its title on the 4:3 side margin and body width", () => {
    expect(value(startIds.deck, "size")).toEqual({ w: 1440, h: 1080 })
    expect(value(startIds.title, "box")).toMatchObject({ x: 96, w: 1248 })
  })

  it("leaves a deck with no format at 1920 by 1080", () => {
    expect(written(startIds.deck, "size")).toEqual({ w: 1920, h: 1080 })
  })
})

it.each(["deck", "page"] as const)("finds a taste format for every format a %s can be made in", (product) => {
  expect(productFormats[product].map(({ name }) => name)).toEqual([...productDefaults[product].formats])
})

it.each([
  [undefined, 1920, 1080],
  ["wide", 1920, 1080],
  ["tall", 1080, 1920],
  ["square", 1080, 1080],
] as const)("starts a film left on Auto or made %s at its exact size", (format, w, h) => {
  const made = doom.applyEdit(doom.emptyDoom, { ...startEdit({ product: "motion", format }), rev: doom.rev(1) })
  if (doom.isRefusal(made)) throw new Error(JSON.stringify(made))
  expect(doom.deckOf(made).size).toEqual({ w, h, product: "motion" })
})

describe("a new page file", () => {
  const opened = (format: (typeof productDefaults.page.formats)[number]) => {
    const made = doom.applyEdit(doom.emptyDoom, { ...startEdit({ product: "page", format }), rev: doom.rev(1) })
    if (doom.isRefusal(made)) throw new Error(JSON.stringify(made))
    return made
  }

  it.each(productFormats.page)("is one blank page at the size of $name, named for a page", ({ name, size }) => {
    const file = opened(name as (typeof productDefaults.page.formats)[number])
    const pages = doom.slidesOf(file)
    expect(doom.deckOf(file).size).toEqual(size)
    expect(doom.deckName(file)).toBe("Blank page")
    expect(pages.map((page) => page.name)).toEqual(["Page 1"])
    expect(doom.childrenOf(file, pages[0]!.id)).toEqual([])
    expect([...doom.deckTexts(file)]).toEqual([])
  })

  it("starts Portrait when no format is asked for", () => {
    expect(startEdit({ product: "page" }).writes).toContainEqual({
      node: startIds.deck,
      prop: "size",
      value: { w: 1080, h: 1350 },
    })
  })
})

it.each([
  ["deck", "Blank deck"],
  ["page", "Blank page"],
  ["motion", "Blank video"],
] as const)("names a new %s file %s until its first title does", (product, name) => {
  const start = doom.applyEdit(doom.emptyDoom, { ...startEdit({ product }), rev: doom.rev(1) })
  if (doom.isRefusal(start)) throw new Error(JSON.stringify(start))
  expect(doom.deckName(start)).toBe(name)
  expect(startEdit({ product }).writes).toContainEqual({ node: startIds.deck, prop: "nameFollows", value: true })
})
