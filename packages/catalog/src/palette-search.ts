import { type Feel, feelFit, feelOf, meaningsOf, wordsOf } from "./feel-search.js"
import rows from "./palettes.json" with { type: "json" }

type FoundPalette = {
  readonly name: string
  readonly from: string
  readonly colors: Readonly<Record<string, string>>
}

type Entry = FoundPalette & { readonly tags: Feel }

const meanings = meaningsOf({
  "tech futuristic dark": "crypto blockchain cyberpunk",
  "neon retro": "vaporwave y2k eighties synthwave",
  "bold black": "brutalist streetwear graffiti automotive car",
  "colourful playful": "comic manga tropical candy",
  "gentle pastel": "motherhood baby parenting maternity",
  "dark red": "horror halloween",
  cream: "beige ivory sand",
  "earthy brown": "earth leather wood craft beer",
  blue: "navy azure",
  green: "emerald olive sage lime mint",
  purple: "violet lilac plum",
  "red vivid": "crimson burgundy maroon",
  orange: "coral peach tangerine",
  "gold yellow": "golden mustard",
  "retro earthy": "midcentury mid century",
  "calm gentle": "relaxing peaceful quiet soft serene soothing",
  "luxury premium": "luxurious expensive rich vip exclusive opulent",
  "elegant luxury": "refined chic classy sophisticated",
  "corporate trustworthy": "business professional company b2b serious report law legal attorney insurance government",
  "finance bank": "money investment trading",
  "playful colourful": "fun happy cheerful joyful friendly",
  "kids playful": "kid child school toy",
  "nature organic": "natural eco green environment plant botanical",
  sustainability: "sustainable climate esg",
  "ocean sea": "water marine blue",
  sunset: "dusk evening",
  "retro vintage": "old nostalgic seventy",
  earthy: "rustic terracotta clay autumnal",
  autumn: "fall harvest",
  "vivid bold": "bright strong loud saturated",
  "pastel gentle": "light baby",
  "dark night": "black midnight moody",
  "minimal neutral": "clean simple plain monochrome",
  "tech futuristic": "technology digital software cyber",
  "health medical": "healthcare doctor pharmacy clinic",
  "food restaurant": "menu cooking kitchen",
  "wellness spa": "massage meditation",
  beauty: "makeup cosmetic salon",
  "wedding romantic": "love bride",
  "sport energy": "gym athletic football",
  colourful: "multicolour rainbow vibrant",
  "tet lunar": "vietnamese chinese",
  christmas: "xmas",
})

let held: readonly Entry[] | undefined
const entries = (): readonly Entry[] =>
  (held ??= rows.map((row) => {
    const [name = "", from = "", colors = "", tags = ""] = row.split("|")
    const [background = "", text = "", background2 = "", text2 = "", link = "", ...accents] = colors
      .split(" ")
      .map((color) => `#${color}`)
    return {
      name,
      from,
      colors: {
        background,
        text,
        background2,
        text2,
        link,
        ...Object.fromEntries(accents.map((accent, index) => [`accent${String(index + 1)}`, accent])),
      },
      tags: new Map([
        ...feelOf(tags),
        ...name
          .toLowerCase()
          .split(" ")
          .map((word) => [word, 1] as const),
      ]),
    }
  }))

export function findPalettes(query: string, count: number): readonly FoundPalette[] {
  const words = wordsOf(query)
  return entries()
    .map((palette) => ({ palette, fit: feelFit(palette.tags, words, meanings) }))
    .filter(({ fit }) => fit > 0)
    .toSorted((left, right) => right.fit - left.fit)
    .slice(0, count)
    .map(({ palette: { name, from, colors } }) => ({ name, from, colors }))
}

export const paletteNamed = (name: string): FoundPalette["colors"] =>
  entries().find((palette) => palette.name === name)?.colors ?? {}
