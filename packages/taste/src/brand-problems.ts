import { type Doom, type Hex, type NodeId, type Write, channels, deckNode, deckOf, familyOf } from "@airdesign/doom"
import { resolveFont } from "@airdesign/fonts"

import { accentContrast, accentRatios, hueOf, readableAccent } from "./templates/brand-color.js"
import { variablesOf } from "./variables/index.js"

export type BrandProblem = { readonly node: NodeId } & (
  | {
      readonly code: "brand-contrast"
      readonly color: Hex
      readonly ratio: number
      readonly min: number
      readonly marks: boolean
      readonly readable?: Hex
    }
  | {
      readonly code: "brand-hue"
      readonly color: Hex
      readonly near: "positive" | "negative"
      readonly nearColor: Hex
      readonly gap: number
      readonly min: number
    }
  | { readonly code: "font-pair"; readonly heading: string; readonly body: string; readonly bodyText: boolean }
)

const textCategories = new Set(["Sans Serif", "Serif"])
const leastSaturation = 0.25

const hueGap = (one: number, two: number) => Math.min(Math.abs(one - two), 360 - Math.abs(one - two))

const category = (font: string) => resolveFont(familyOf(font))?.category

function pairProblem(node: NodeId, heading: string, body: string): BrandProblem | undefined {
  const [top, under] = [category(heading), category(body)]
  if (top === undefined || under === undefined) return undefined
  if (!textCategories.has(under)) return { code: "font-pair", node, heading, body, bodyText: false }
  if (familyOf(heading) === familyOf(body) || (top === "Serif" && under === "Sans Serif")) return undefined
  return { code: "font-pair", node, heading, body, bodyText: true }
}

export function brandProblems(doom: Doom, writes?: readonly Write[]): readonly BrandProblem[] {
  const deck = deckNode(doom)
  if (deck === undefined) return []
  if (writes !== undefined && !writes.some(({ node, prop }) => node === deck.id && prop === "theme")) return []
  const { theme, size, values } = deckOf(doom)
  const { accent1 } = theme.colors
  const found: BrandProblem[] = []
  const { text, fill } = accentRatios(accent1, theme)
  if (text < accentContrast.text || fill < accentContrast.fill) {
    const marks = fill < accentContrast.fill
    const ratio = Math.floor((marks ? fill : text) * 10) / 10
    const readable = readableAccent(accent1, theme)
    found.push({
      code: "brand-contrast",
      node: deck.id,
      color: accent1,
      ratio,
      min: marks ? accentContrast.fill : accentContrast.text,
      marks,
      ...(readable === undefined ? {} : { readable }),
    })
  }
  const least = Number(variablesOf(theme, size, values)["layout.quality.meaningHueGap"])
  const point = hueOf(channels(accent1))
  if (point.s >= leastSaturation)
    for (const near of ["negative", "positive"] as const) {
      const meaning = hueOf(channels(theme.colors[near]))
      const gap = Math.round(hueGap(point.h, meaning.h))
      if (meaning.s >= leastSaturation && gap < least) {
        found.push({
          code: "brand-hue",
          node: deck.id,
          color: accent1,
          near,
          nearColor: theme.colors[near],
          gap,
          min: least,
        })
        break
      }
    }
  const pair = pairProblem(deck.id, theme.fonts.heading, theme.fonts.body)
  return pair === undefined ? found : [...found, pair]
}
