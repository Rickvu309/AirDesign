import { productFormats } from "@airdesign/taste"
import { expect, it } from "vitest"
import { printPage } from "./print-page"

it("prints a 16:9 deck on a 13.33 by 7.5 inch page, painted 1280 px wide", () => {
  expect(printPage({ w: 1920, h: 1080, product: "deck" })).toEqual({
    rule: "@page { size: 13.3333in 7.5in; margin: 0; }",
    w: 1280,
    h: 720,
    paintWidth: 1280,
  })
})

it("keeps the file's own shape for a deck that is not 16:9, a screen page and a custom page", () => {
  const rule = "@page { size: 13.3333in 10in; margin: 0; }"
  expect(printPage({ w: 1024, h: 768, product: "deck" })).toMatchObject({ rule, h: 960 })
  expect(printPage({ w: 1000, h: 750, product: "page" })).toMatchObject({ rule, h: 960 })
  expect(printPage({ w: 1080, h: 1080, product: "page" })).toMatchObject({ w: 1280, h: 1280, paintWidth: 1280 })
  expect(printPage({ w: 1414, h: 2000, product: "deck" })).toMatchObject({ w: 1280, h: 1810 })
})

it.each(productFormats.page.filter(({ paper }) => paper !== undefined))(
  "prints $name on its paper, and paints the sheet to every edge",
  ({ size, paper }) => {
    const { rule, w, h, paintWidth } = printPage(size)
    const millimetres = (px: number) => (px / 96) * 25.4
    expect(Math.abs(millimetres(w) - paper!.w)).toBeLessThan(0.35)
    expect(Math.abs(millimetres(h) - paper!.h)).toBeLessThan(0.35)
    expect(rule).toBe(`@page { size: ${String(w)}px ${String(h)}px; margin: 0; }`)
    expect(paintWidth).toBeGreaterThanOrEqual(w)
    expect((paintWidth * size.h) / size.w).toBeGreaterThanOrEqual(h - 0.001)
    expect(paintWidth - w).toBeLessThan(1)
  },
)
