import * as doom from "@airdesign/doom"
import { problemRules, style } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { callTool } from "./call-tool.js"
import { brandImages, brandRatio } from "./testing/brand-logos.js"
import { logoScripts } from "./testing/logo-scripts.js"
import { memoryDecks } from "./testing/memory-decks.js"

const deckId = "deck"
const estimate = doom.measureWith({})

function started(theme: string) {
  const grown = doom.doomFromTree({ theme: style(theme)!.theme, slides: [{ name: "Logos", children: [] }] })
  return { fold: grown.doom, slide: grown.slides[0]! }
}

async function built(theme: string, script: (slide: string) => string) {
  const { fold, slide } = started(theme)
  const host = { ...memoryDecks(() => fold, new Map([[deckId, fold]])), images: brandImages }
  const answer = await callTool(
    "airdesign_execute",
    { deck: deckId, script: script(slide) },
    { agent: "test", mint: () => "call1" },
    host,
  )
  return { answer, end: host.decks.get(deckId as never)!, slide }
}

const pictures = (end: doom.Doom, slide: doom.NodeId) =>
  doom.resolveSlide(end, slide, estimate).flatMap(function walk(node): readonly doom.Resolved[] {
    return [...(node.fills.some((paint) => paint.kind === "image") ? [node] : []), ...node.children.flatMap(walk)]
  })

const luminance = (hex: string) => {
  const linear = [1, 3, 5].map((at) => {
    const channel = Number.parseInt(hex.slice(at, at + 2), 16) / 255
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!
}
const contrast = (one: string, other: string) => {
  const [light, dark] = [luminance(one), luminance(other)].sort((a, b) => b - a)
  return (light! + 0.05) / (dark! + 0.05)
}

const ink = ({ box, fills }: doom.Resolved) => {
  const asset = fills.flatMap((paint) => (paint.kind === "image" ? [paint.asset] : []))[0]!
  const ratio = brandRatio(asset)!
  const w = Math.min(box.w, box.h * ratio)
  return { w, h: w / ratio, ratio }
}
const area = (picture: doom.Resolved) => ink(picture).w * ink(picture).h

describe("logo layouts from the kit", () => {
  for (const theme of ["consulting", "midnight"])
    for (const [layout, script] of Object.entries(logoScripts))
      it(`builds ${layout} on ${theme} with no layout, theme or contrast problem`, async () => {
        const { answer, end, slide } = await built(theme, script)
        expect(answer.fields, JSON.stringify(answer.fields)).toMatchObject({ ok: true })
        const shown = pictures(end, slide)
        expect(shown.length).toBeGreaterThan(0)
        expect(doom.layoutProblems(end, [slide], estimate, problemRules)).toEqual([])
        expect(answer.fields.problems ?? []).toEqual([])
        const backdrop = doom.deckOf(end).theme.colors.background
        for (const picture of shown) {
          const recolor = picture.fills.flatMap((paint) => (paint.kind === "image" ? [paint.recolor] : []))[0]
          if (recolor !== undefined) expect(contrast(recolor, backdrop)).toBeGreaterThanOrEqual(3)
          expect(ink(picture).h).toBeGreaterThanOrEqual(24)
          expect(Math.abs(picture.box.w / picture.box.h / ink(picture).ratio - 1)).toBeLessThanOrEqual(0.03)
        }
        expect(Math.max(...shown.map(area)) / Math.min(...shown.map(area))).toBeLessThanOrEqual(1.4)
      })
})

describe("balance", () => {
  it("refuses a layer that is not a picture", async () => {
    const { answer } = await built(
      "consulting",
      (slide) => `const t = insert({ parent: "${slide}", kind: "text", text: "Hi" }); balance({ targets: [t] })`,
    )
    expect(answer.fields).toMatchObject({ ok: false, refusal: "field", field: "targets" })
    expect(String(answer.fields.note)).toContain("balance takes pictures")
  })

  it("balances a card's picture inside its card, keeping the card's inset", async () => {
    const { answer, end, slide } = await built(
      "midnight",
      (slide) => `
        const box = { x: 200, y: 200, w: 400, h: 200 }
        const card = insert({ parent: "${slide}", kind: "picture", fill: { image: "brand:acme.example" }, box })
        const mark = insert({ parent: "${slide}", kind: "picture", fill: { image: "brand:microsoft.com" }, box: { ...box, x: 800 } })
        balance({ targets: [card, mark] })`,
    )
    expect(answer.fields).toMatchObject({ ok: true })
    const shown = pictures(end, slide)
    expect(shown).toHaveLength(2)
    const [inner, outer] = [shown.find((node) => ink(node).ratio === 2)!, shown.find((node) => ink(node).ratio !== 2)!]
    expect(inner.box.w / inner.box.h).toBeCloseTo(2, 1)
    const card = doom.resolveSlide(end, slide, estimate).find((node) => node.children.includes(inner))!
    expect([card.box.w - inner.box.w, card.box.h - inner.box.h]).toEqual([56, 56])
    expect(area(outer) / area(inner)).toBeLessThanOrEqual(1.4)
  })
})
