import { describe, expect, it } from "vitest"
import { accentContrast, accentRatios, brandColor, readableAccent } from "../starts/brand-color.js"
import type { Theme } from "../model/theme.js"
import { art } from "../testing/brand-color-art.js"

type Pixel = readonly [number, number, number, number]

const pixelsOf = (runs: readonly (readonly [Pixel, number])[]) =>
  Uint8Array.from(runs.flatMap(([pixel, count]) => Array.from({ length: count }, () => pixel).flat()))

const clear: Pixel = [0, 0, 0, 0]

describe("a logo's brand colour", () => {
  it("is its largest saturated colour, ignoring see-through, near-white, near-black and grey pixels", () => {
    const pixels = pixelsOf([
      [clear, 500],
      [[255, 255, 255, 255], 300],
      [[10, 10, 12, 255], 300],
      [[128, 128, 130, 255], 200],
      [[0x63, 0x5b, 0xff, 255], 120],
      [[0x64, 0x5c, 0xfe, 255], 20],
      [[0xe5, 0x09, 0x14, 255], 60],
      [[0xff, 0x00, 0x00, 60], 400],
    ])
    expect(brandColor(pixels, 4)).toBe(art.stripe)
  })

  it("is the exact fill of a flat logo, so a bundled SVG keeps its own hex", () => {
    expect(brandColor(pixelsOf([[[0xff, 0xcd, 0x11, 255], 50]]), 4)).toBe(art.caterpillar)
  })

  it("is absent from a black, white or grey logo, and from a speck of colour", () => {
    expect(brandColor(pixelsOf([[[20, 20, 20, 255], 400]]), 4)).toBeUndefined()
    expect(
      brandColor(
        pixelsOf([
          [[20, 20, 20, 255], 1_000],
          [[0xe5, 0x09, 0x14, 255], 5],
        ]),
        4,
      ),
    ).toBeUndefined()
    expect(brandColor(pixelsOf([[clear, 100]]), 4)).toBeUndefined()
  })
})

const theme = (background: `#${string}`, background2: `#${string}`) =>
  ({ colors: { background, background2 } }) as unknown as Theme

describe("a readable accent from a brand colour", () => {
  const light = theme(art.white, art.panel)
  const dark = theme(art.night, art.nightPanel)

  it("keeps a brand colour that already passes", () => {
    expect(readableAccent(art.ikeaUpper, light)).toBe(art.ikea)
  })

  it("keeps the hue and moves lightness the least that passes, both ways", () => {
    for (const [brand, on] of [
      [art.deere, light],
      [art.caterpillar, light],
      [art.tiffany, light],
      [art.slack, dark],
      [art.ikea, dark],
    ] as const) {
      const accent = readableAccent(brand, on)
      expect(accent, brand).toBeDefined()
      const ratios = accentRatios(accent!, on)
      expect(ratios.text).toBeGreaterThanOrEqual(accentContrast.text)
      expect(ratios.fill).toBeGreaterThanOrEqual(accentContrast.fill)
    }
    expect(readableAccent(art.deere, light)).toMatch(/^#[0-9a-f]{6}$/)
  })

  it("finds none when no lightness of the hue can pass on both backgrounds", () => {
    expect(readableAccent(art.red, theme(art.white, art.charcoal))).toBeUndefined()
  })
})
