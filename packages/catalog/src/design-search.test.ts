import { describe, expect, it } from "vitest"
import { findFonts, findPalettes } from "./design-search.js"

const fonts = (query: string, count = 8) => findFonts(query, count).map(({ font }) => font)
const palettes = (query: string, count = 5) => findPalettes(query, count).map(({ name }) => name)

const luminance = (color: string) =>
  [1, 3, 5]
    .map((at) => parseInt(color.slice(at, at + 2), 16) / 255)
    .map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4))
    .reduce((sum, part, at) => sum + part * [0.2126, 0.7152, 0.0722][at]!, 0)

const contrast = (one: string, other: string) => {
  const [dark = 0, light = 0] = [luminance(one), luminance(other)].toSorted((left, right) => left - right)
  return (light + 0.05) / (dark + 0.05)
}

describe("finding fonts by feel", () => {
  it.each([
    ["art deco", "Limelight"],
    ["wedding invitation", "Great Vibes"],
    ["code", "JetBrains Mono"],
    ["bold sport poster", "Anton"],
    ["spooky halloween", "Creepster"],
    ["modern startup", "Space Grotesk"],
    ["playful kids", "Fredoka"],
    ["retro seventies", "Caprasimo"],
  ])("finds for %s the font %s", (query, font) => {
    expect(fonts(query, 12)).toContain(font)
  })

  it("keeps to fonts that write the language asked for", () => {
    const found = findFonts("elegant serif vietnamese", 24)
    expect(found).toHaveLength(24)
    expect(found.filter(({ scripts }) => !scripts.includes("vietnamese"))).toEqual([])
    expect(findFonts("thai", 3).every(({ scripts }) => scripts.includes("thai"))).toBe(true)
  })

  it.each(["simplified chinese", "traditional chinese", "chinese elegant", "hong kong"])(
    "finds fonts for %s",
    (query) => {
      expect(findFonts(query, 3)).toHaveLength(3)
    },
  )

  it.each([
    ["elegant sans serif", ["sans-serif", "display"]],
    ["bold sans-serif", ["sans-serif", "display"]],
    ["warm serif", ["serif", "display"]],
  ])("keeps %s to its kind", (query, kinds) => {
    const found = findFonts(query, 24)
    expect(found).toHaveLength(24)
    expect(found.filter(({ kind }) => !kinds.includes(kind))).toEqual([])
  })

  it("answers a query of any length at once, and reads a word JavaScript also knows", () => {
    const words = Array.from({ length: 60_000 }, (_, at) => `word${String(at)}`).join(" ")
    const started = Date.now()
    findFonts(words, 8)
    findPalettes(words, 8)
    expect(Date.now() - started).toBeLessThan(1_000)
    expect(fonts("constructor elegant")).toEqual(fonts("elegant"))
  })

  it("finds a font by its name", () => {
    expect(fonts("playfair display")[0]).toBe("Playfair Display")
  })

  it("answers nothing for words no font is known by", () => {
    expect(fonts("zzyzx")).toEqual([])
    expect(fonts("")).toEqual([])
  })
})

describe("finding palettes by mood", () => {
  it.each([
    ["luxury jewellery", "Black tie"],
    ["calm spa", "Quiet spa"],
    ["ocean", "Deep sea"],
    ["coffee shop", "Espresso"],
    ["Tết", "Lunar red"],
    ["christmas", "Winter feast"],
    ["corporate finance report", "Boardroom"],
  ])("finds for %s the palette %s", (query, name) => {
    expect(palettes(query)).toContain(name)
  })

  it("answers a dark palette for a dark mood", () => {
    for (const { colors } of findPalettes("dark red", 3)) expect(luminance(colors["background"]!)).toBeLessThan(0.1)
  })

  const every = [
    ...new Map(
      ["colourful", "muted", "dark", "red", "blue", "green", "yellow", "grey", "pink", "brown", "purple"]
        .flatMap((query) => findPalettes(query, 566))
        .map((palette) => [palette.name + palette.from, palette] as const),
    ).values(),
  ]

  it.each([
    ["text", "background", 4.5],
    ["text", "background2", 4.5],
    ["text2", "background", 4.5],
    ["text2", "background2", 4.5],
    ["link", "background", 4.5],
    ["accent1", "background", 3],
  ])("keeps %s readable on %s in every palette", (ink, ground, least) => {
    expect(every.length).toBeGreaterThan(500)
    expect(every.filter(({ colors }) => contrast(colors[ink]!, colors[ground]!) < least)).toEqual([])
  })

  it("answers nothing for words no palette is known by", () => {
    expect(palettes("zzyzx")).toEqual([])
  })
})
