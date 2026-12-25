import { describe, expect, it } from "vitest"
import { findFonts, findLooks, findPalettes } from "./design-search.js"
import allLooks from "./looks.json" with { type: "json" }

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
    const marks = `a${"\u0301\u0323".repeat(400_000)}`
    findFonts(marks, 8)
    findLooks(marks, 8)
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

describe("finding a whole look for a subject", () => {
  const names = (query: string, count = 3) => findLooks(query, count).map(({ name }) => name)
  const writing = (script: string) => findFonts(script, 2_000).map(({ font }) => font)
  const fontsOf = (query: string) =>
    findLooks(query, 8).flatMap(({ fonts: { heading, body } }) => [...heading, ...body])

  it.each([
    ["vinyl funk soul night", "Record sleeve"],
    ["vietnamese tea premium", "Vietnamese lacquer"],
    ["freight board quarterly", "Transit signs"],
    ["wedding invitation", "Love letter"],
    ["đám cưới", "Love letter"],
    ["phishing webinar", "Security tape"],
    ["hospital vaccine research", "Lab report"],
    ["kids summer camp", "Clay toybox"],
    ["funeral memorial", "Quiet gallery"],
    ["profit and loss statement", "Finance ledger"],
  ])("finds for %s the look %s", (query, look) => {
    expect(names(query)).toContain(look)
  })

  it.each(["law firm", "hackathon", "?"])("gives three looks even when few suit %s", (query) => {
    expect(new Set(names(query)).size).toBe(3)
  })

  it("marks the calm looks it gives when nothing suits", () => {
    expect(findLooks("zzz", 8).map(({ name, suits }) => [name, suits])).toEqual([
      ["Swiss grid", false],
      ["Quiet gallery", false],
      ["Editorial magazine", false],
      ["Botanical plate", false],
    ])
    expect(findLooks("vinyl", 1)[0]!.suits).toBe(true)
  })

  it("names only fonts and palettes that exist, with one of each kind that writes Vietnamese", () => {
    const vietnamese = writing("vietnamese")
    for (const { name, headings, bodies, palettes: suited } of allLooks) {
      for (const font of [...headings, ...bodies]) expect(fonts(font, 2_000), `${name} ${font}`).toContain(font)
      for (const palette of suited) expect(palettes(palette, 600), `${name} ${palette}`).toContain(palette)
      for (const kind of [headings, bodies])
        expect(
          kind.some((font) => vietnamese.includes(font)),
          name,
        ).toBe(true)
    }
  })

  it.each([
    ["premium tea vietnamese", "vietnamese"],
    ["trà sen Hà Nội", "vietnamese"],
    ["quán cà phê Sài Gòn", "vietnamese"],
    ["báo cáo tài chính", "vietnamese"],
    ["phòng khám", "vietnamese"],
    ["日本茶 の cafe", "japanese"],
    ["한국 카페", "korean"],
    ["ресторан москва", "cyrillic"],
    ["رمضان كريم", "arabic"],
    ["ร้านอาหารไทย", "thai"],
    ["קפה תל אביב", "hebrew"],
  ])("keeps %s to fonts that write %s", (query, script) => {
    const known = writing(script)
    expect(fontsOf(query)).not.toEqual([])
    expect(fontsOf(query).filter((font) => !known.includes(font))).toEqual([])
  })

  it("keeps a look's own fonts when a kitchen is named, not a language", () => {
    expect(fontsOf("japanese restaurant")).toEqual(expect.arrayContaining(["Gloock", "Karla"]))
    expect(fontsOf("chinese japanese korean food")).not.toEqual([])
  })

  it("reaches every look by its name, with at most four searches and patterns drawn in its palette", () => {
    for (const { name } of allLooks) {
      const look = findLooks(name, 24).find((each) => each.name === name)!
      expect(look.suits, name).toBe(true)
      expect(look.material.script.match(/photos\(/g)!.length, name).toBeLessThanOrEqual(4)
      if (look.material.script.includes('"pattern"'))
        expect(look.material.script, name).toContain(look.palette.colors.accent1)
    }
  })
})
