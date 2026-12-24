import { deckOf, doomFromTree, type Product, type TextStyleName, type Theme } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { guides, newDeckTheme, productFormats, styles, styleText } from "./index.js"

const slide = deckOf(doomFromTree({ theme: newDeckTheme, slides: [] }).doom).size

type Stated = { readonly where: string; readonly text: string; readonly theme?: Theme }
type Claim = {
  readonly claim: string
  readonly says: RegExp
  readonly in: readonly Stated[]
  readonly code: (match: RegExpMatchArray, stated: Stated) => readonly (number | undefined)[]
}

const textOf = (product: Product): readonly Stated[] =>
  guides(product).map((each) => ({ where: each.name, text: each.markdown }))
const guideText = textOf("deck")
const pageText = textOf("page")

const claims: readonly Claim[] = [
  {
    claim: "the slide size",
    says: /\b(\d+) by (\d+) slide/gi,
    in: guideText,
    code: () => [slide.w, slide.h],
  },
  ...productFormats.page.map(({ name, text }): Claim => ({
    claim: `the ${name} page's smallest text and body size`,
    says: new RegExp(`\\b${name} (\\d+) and (\\d+)`, "gi"),
    in: pageText.filter(({ where }) => where === "real-size" || where === "new-page"),
    code: () => [text.smallest, text.body],
  })),
  ...productFormats.page
    .filter(({ name }) => ["square", "portrait", "story"].includes(name))
    .map(({ name, text }): Claim => ({
      claim: `the ${name} page's smallest text and body size, said once for every phone page`,
      says: /on a phone: (\d+) and (\d+)/g,
      in: pageText.filter(({ where }) => where === "new-page"),
      code: () => [text.smallest, text.body],
    })),
  ...productFormats.page.map(({ name, size }): Claim => ({
    claim: `the ${name} page's width and height`,
    says: new RegExp(`\\b${name}, (\\d+) by (\\d+)`, "gi"),
    in: pageText.filter(({ where }) => where === "new-page"),
    code: () => [size.w, size.h],
  })),
  {
    claim: "the bands a story keeps clear",
    says: /top (\d+) and bottom (\d+) pixels/g,
    in: pageText.filter(({ where }) => where === "page-edge"),
    code: () => {
      const safe = productFormats.page.find(({ name }) => name === "story")?.safe
      return [safe?.top, safe?.bottom]
    },
  },
  ...styles.map(({ id, theme, variants }): Claim => ({
    claim: `${id} text style sizes`,
    says: /`(\w+)`[^`\n.]*? at (\d+)\b/g,
    in: styleText(id)!
      .markdown.split("\n")
      .map((line) => {
        const variant = variants.find(({ name }) => line.trimStart().startsWith(`- \`${name}\`:`))
        return {
          where: `styles/${id}${variant === undefined ? "" : ` ${variant.name}`}`,
          text: line,
          theme: variant?.theme ?? theme,
        }
      }),
    code: ([, name], stated) => [stated.theme?.textStyles[name as TextStyleName]?.size],
  })),
]

describe("numbers the guides share with code", () => {
  it.each(claims)("states $claim as code holds it", ({ says, in: texts, code }) => {
    const stated = texts.flatMap((text) => [...text.text.matchAll(says)].map((match) => ({ text, match })))
    expect(stated.length).toBeGreaterThan(0)
    for (const { text, match } of stated) {
      const numbers = match
        .slice(1)
        .filter((part) => /^\d+$/.test(part))
        .map(Number)
      expect(numbers, `${text.where}: "${match[0]}"`).toEqual(code(match, text))
    }
  })
})
