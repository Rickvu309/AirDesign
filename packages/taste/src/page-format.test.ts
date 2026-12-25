import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import {
  block,
  BlockPropertyError,
  blocks,
  formats,
  paperOf,
  placementRules,
  productFormats,
  style,
  variablesOf,
} from "./index.js"

const { theme } = style("neutral")!
const pages = productFormats.page
const phone = { x: 80, y: 80, w: 920 }
const table = {
  portrait: { size: { w: 1080, h: 1350 }, body: { ...phone, h: 1190 }, paper: undefined },
  square: { size: { w: 1080, h: 1080 }, body: { ...phone, h: 920 }, paper: undefined },
  story: { size: { w: 1080, h: 1920 }, body: { ...phone, y: 270, h: 1270 }, paper: undefined },
  a4: { size: { w: 1414, h: 2000 }, body: { x: 120, y: 120, w: 1174, h: 1760 }, paper: { w: 210, h: 297 } },
  poster: { size: { w: 2000, h: 2828 }, body: { x: 160, y: 160, w: 1680, h: 2508 }, paper: { w: 297, h: 420 } },
}

function regions(size: doom.ProductSize) {
  const variables = variablesOf(theme, size)
  const number = (name: string) => doom.numberVariable(variables, name)
  return {
    title: number("layout.region.title.y"),
    source: number("layout.region.source.y"),
    body: {
      x: number("layout.margin.side"),
      y: number("layout.region.body.y"),
      w: number("layout.region.body.w"),
      h: number("layout.region.body.h"),
    },
  }
}

function drawnAt(name: string, size: doom.ProductSize, room: { w: number; h: number }) {
  try {
    const { box, sizing } = block(name, {}, { theme, size, room }).props as Partial<doom.Props>
    return (sizing?.minW ?? 0) > room.w || (sizing?.minH ?? 0) > room.h ? undefined : box
  } catch (error) {
    if (error instanceof BlockPropertyError) return undefined
    throw error
  }
}

describe("a page in a named format", () => {
  it("has the five sizes in order, each with its own margins, and paper only for print", () => {
    expect(
      pages.map(({ name, size, paper }) => [name, { size: { w: size.w, h: size.h }, body: regions(size).body, paper }]),
    ).toEqual(Object.entries(table))
  })

  it.each(pages)("gives $name one area inside its margins, not a slide's title and source bands", ({ size }) => {
    const { title, source, body } = regions(size)
    expect(title).toBe(body.y)
    expect(source).toBeGreaterThan(body.y)
    expect(source).toBeLessThan(body.y + body.h)
    expect(body.x * 2 + body.w).toBe(size.w)
  })

  it("keeps the print grid at one scale, so a type size means the same on A4 and on the poster", () => {
    const perMillimetre = pages.flatMap(({ size, paper }) => (paper === undefined ? [] : [size.w / paper.w]))
    expect(perMillimetre).toHaveLength(2)
    expect(perMillimetre[0]).toBeCloseTo(perMillimetre[1]!, 2)
    expect((16 / perMillimetre[0]!) * (72 / 25.4)).toBeCloseTo(6.7, 1)
  })

  it("keeps a story's words and its free placement clear of the phone app's own controls", () => {
    const { size, safe } = pages.find(({ name }) => name === "story")!
    const { body } = regions(size)
    expect(body.y).toBeGreaterThanOrEqual(safe!.top)
    expect(size.h - body.y - body.h).toBeGreaterThanOrEqual(safe!.bottom)
    const grown = doom.doomFromTree({ theme, size, slides: [{ children: [] }] })
    for (const region of ["body", "margins"] as const)
      expect(doom.contentAreaOf(grown.doom, grown.slides[0]!, placementRules, region)).toEqual(body)
  })

  it.each(pages)("gives no block a default size past the body in $name", ({ size }) => {
    const { body } = regions(size)
    const past = Object.entries(variablesOf(theme, size)).filter(([name, value]) => {
      const side = /^(?:layout\.region|sizing)\.\w+\.([wh])$/.exec(name)?.[1] as "w" | "h" | undefined
      return side !== undefined && typeof value === "number" && value > body[side]
    })
    expect(past).toEqual([])
  })

  const parts = [0, 1, 2, 3] as const
  const shortestOfEachWidth = pages.filter(({ name }) => name !== "portrait" && name !== "story")
  const sweeps = shortestOfEachWidth.flatMap(({ name, size }) => parts.map((part) => ({ name, size, part })))
  it.each(sweeps)("keeps each block placed by region inside $name, or refuses it: part $part", ({ size, part }) => {
    const { body } = regions(size)
    const swept = blocks(variablesOf(theme, size), theme).filter((_, at) => at % parts.length === part)
    const drawn = swept.flatMap(({ name, fills }) => {
      const at = fills === "slide" ? { x: 0, y: 0, w: size.w, h: size.h } : body
      const box = drawnAt(name, size, { w: at.w, h: at.h })
      return box === undefined ? [] : [{ name, right: at.x + box.w, bottom: at.y + box.h }]
    })
    expect(drawn.length).toBeGreaterThan(5)
    expect(drawn.filter(({ right, bottom }) => right > size.w || bottom > size.h)).toEqual([])
  })
})

describe("a size that two products share", () => {
  it("lays a 1920 by 1080 page out as a page and a 1920 by 1080 deck as a slide", () => {
    const size = { w: 1920, h: 1080 }
    expect(regions({ ...size, product: "deck" })).toEqual({
      title: 80,
      source: 990,
      body: { x: 120, y: 280, w: 1680, h: 680 },
    })
    expect(regions({ ...size, product: "page" }).body).toEqual({ x: 142, y: 80, w: 1636, h: 920 })
  })

  it("scales a page outside the table from the page nearest its shape", () => {
    expect(regions({ w: 540, h: 960, product: "page" }).body).toEqual({ x: 40, y: 135, w: 460, h: 635 })
    expect(regions({ w: 1080, h: 1080, product: "page" })).not.toEqual(regions({ w: 1080, h: 1080, product: "deck" }))
  })

  it("finds paper by product and size together, and none for a size outside the table", () => {
    expect(paperOf({ w: 1414, h: 2000, product: "page" })).toEqual({ w: 210, h: 297 })
    expect(paperOf({ w: 1414, h: 2000, product: "deck" })).toBeUndefined()
    expect(paperOf({ w: 1080, h: 1080, product: "page" })).toBeUndefined()
    expect(paperOf({ w: 1400, h: 2000, product: "page" })).toBeUndefined()
  })

  it("keeps the deck's own formats out of a page's list", () => {
    expect(productFormats.deck).toBe(formats)
    expect(pages.map(({ size }) => size.product)).toEqual(pages.map(() => "page"))
  })
})
