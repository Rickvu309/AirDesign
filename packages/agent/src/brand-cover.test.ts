import * as doom from "@airdesign/doom"
import { accentContrast, accentRatios, readableAccent, style } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { callTool } from "./call-tool.js"
import type { NamedImages } from "./named-image.js"
import { brandAsset, brandImages } from "./testing/brand-logos.js"
import { memoryDecks } from "./testing/memory-decks.js"
import { colors } from "./testing/brand-colors-art.js"

const deckId = "deck"

function started(theme: string, slides = 1) {
  const grown = doom.doomFromTree({
    theme: style(theme)!.theme,
    slides: Array.from({ length: slides }, (_, at) => ({ name: `Slide ${String(at + 1)}`, children: [] })),
  })
  return { fold: grown.doom, slides: grown.slides }
}

async function ran(theme: string, script: (slides: readonly string[]) => string, slides = 1) {
  const { fold, slides: ids } = started(theme, slides)
  const asked: string[] = []
  const images = async (deck: unknown, names: readonly string[]): Promise<NamedImages> => {
    asked.push(...names)
    return brandImages(deck, names)
  }
  const host = { ...memoryDecks(() => fold, new Map([[deckId, fold]])), images }
  const answer = await callTool(
    "airdesign_execute",
    { deck: deckId, script: script(ids) },
    { agent: "test", mint: () => "call1" },
    host,
  )
  return { answer, end: host.decks.get(deckId as never)!, asked, slides: ids }
}

const cover = (brand: string) => (slides: readonly string[]) =>
  `
const s = ${JSON.stringify(slides[0])}
insert({ parent: s, kind: "picture", fill: { image: "brand:${brand}" }, box: { x: 120, y: 120, w: 360, h: 160 } })
variables({ colors: { accent1: "brand:${brand}" } })
insert({ parent: s, kind: "text", textStyle: "title", text: "Caterpillar fleet review", box: { x: 120, y: 420, w: 1200, h: 120 } })
get()`

describe("a branded cover in one airdesign_execute call", () => {
  for (const theme of ["consulting", "midnight"])
    it(`places the logo by brand and sets a readable brand accent on ${theme}`, async () => {
      const { answer, end, asked } = await ran(theme, cover("caterpillar.com"))
      expect(answer.fields, JSON.stringify(answer.fields)).toMatchObject({ ok: true })
      const { theme: after } = doom.deckOf(end)
      const accent = after.colors.accent1
      const ratios = accentRatios(accent, after)
      expect(ratios.text).toBeGreaterThanOrEqual(accentContrast.text)
      expect(ratios.fill).toBeGreaterThanOrEqual(accentContrast.fill)
      expect(accent).toBe(readableAccent(colors["caterpillar.com"]!, after))
      expect(asked).toEqual(["brand:caterpillar.com"])
      const logo = doom.deckPictures(end)
      expect(logo).toEqual([expect.objectContaining({ asset: brandAsset("caterpillar.com"), name: "Caterpillar" })])
      expect((answer.fields.result as { pictures: unknown }).pictures).toEqual([
        { image: brandAsset("caterpillar.com"), name: "Caterpillar" },
      ])
    })

  it("reuses one fetched logo across three slides in the same call", async () => {
    const { answer, end, asked } = await ran(
      "consulting",
      (slides) => `
for (const s of ${JSON.stringify(slides)}) insert({ parent: s, kind: "picture", fill: { image: "brand:stripe.com" } })
const [again] = get().pictures
insert({ parent: ${JSON.stringify(slides[0])}, kind: "picture", fill: { image: again.image } })`,
      3,
    )
    expect(answer.fields, JSON.stringify(answer.fields)).toMatchObject({ ok: true })
    expect(asked).toEqual(["brand:stripe.com", brandAsset("stripe.com")])
    expect(doom.imageAssets(end)).toEqual(new Set([brandAsset("stripe.com")]))
  })

  it("says why a brand gives no accent, and lands nothing", async () => {
    const grey = await ran("consulting", () => `variables({ colors: { accent1: "brand:github.com" } })`)
    expect(grey.answer.fields).toMatchObject({ ok: false })
    expect(String(grey.answer.fields.note)).toContain("no brand colour")
    const background = await ran("consulting", () => `variables({ colors: { background: "brand:stripe.com" } })`)
    expect(String(background.answer.fields.note)).toContain("accent1 to accent6 or link")
    const missing = await ran("consulting", () => `variables({ colors: { accent1: "brand:nothing.example" } })`)
    expect(String(missing.answer.fields.note)).toContain("no logo was found")
  })
})
