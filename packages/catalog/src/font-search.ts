import { asRead, type Feel, feelFit, feelOf, meaningsOf, plain, type Word, wordsOf } from "./feel-search.js"
import rows from "./font-feel.json" with { type: "json" }

type FoundFont = {
  readonly font: string
  readonly kind: string
  readonly feel: readonly string[]
  readonly weights: string
  readonly italic: boolean
  readonly scripts: readonly string[]
}

type Entry = FoundFont & {
  readonly tags: Feel
  readonly drawn: number
  readonly order: number
}

const meanings = meaningsOf({
  "corporate competent":
    "law legal attorney government civic insurance university lecture academic education medical hospital health clinic pharmacy",
  "startup geometric-sans": "crypto fintech app mobile product automotive car",
  "luxury elegant": "hotel perfume cosmetic wine property gallery museum",
  "geometric-sans competent": "architecture real estate scandinavian nordic",
  "friendly sincere": "nonprofit charity community travel tourism motherhood parenting family",
  "editorial vintage": "restaurant menu cafe coffee bakery culinary",
  "vintage rugged": "beer craft whisky brewery barber vinyl market street",
  "sport loud": "gym fitness football athletic",
  "poster loud": "music festival event concert manga comic graffiti street",
  "calm sincere": "yoga meditation",
  "futuristic gaming": "cyberpunk neon vaporwave y2k esports",
  "fancy vintage": "jazz circus theatre",
  "didone-serif fat-face-serif": "contrast didot",
  "easy-reading": "legible accessible clear",
  "techno competent": "science engineering data research",
  "competent easy-reading": "dashboard interface",
  calm: "quiet relaxed gentle soft peaceful spa wellness serene",
  "business competent": "corporate professional trustworthy finance bank consulting serious report official",
  "competent neo-grotesque-sans grotesque-sans": "clean minimal neutral swiss modernist ui helvetica arial",
  "sophisticated didone-serif": "luxury premium fashion refined jewellery vogue",
  "sophisticated fancy didone-serif old-style-garalde-serif": "elegant wedding graceful chic beauty",
  "fancy formal": "ornate decorative invitation calligraphy",
  vintage: "retro old antique classic heritage nostalgic",
  "blobby wacky": "groovy seventy sixty hippie",
  "playful childlike happy": "fun kid children cheerful friendly school toy",
  "cute rounded-sans": "sweet adorable baby",
  "rounded-sans superellipse-sans": "round rounded bubbly",
  "futuristic techno": "tech sci fi scifi cyber space digital ai robot gaming",
  "innovative geometric-sans": "modern startup contemporary saas",
  "geometric-sans geometric-slab": "geometric bauhaus futura avenir",
  "loud rugged": "bold strong heavy impact headline poster big display loud sport",
  "rugged distressed stencil woodtype": "industrial tough construction rough western military grunge",
  "handwritten informal artistic": "handwriting hand script personal casual handwritten",
  brush: "brushy paint painted",
  "excited active": "energetic dynamic energy fast",
  "artistic innovative wacky": "creative unusual quirky experimental weird",
  "sincere easy-reading transitional-serif old-style-garalde-serif":
    "editorial book reading readable literary long text warm human",
  "transitional-serif old-style-garalde-serif modern-serif didone-serif scotch-serif humanist-venetian-serif":
    "serif newspaper magazine",
  "neo-grotesque-sans grotesque-sans humanist-sans geometric-sans rounded-sans superellipse-sans glyphic-sans": "sans",
  "humanist-slab geometric-slab clarendon-slab": "slab",
  monospace: "mono code coding developer terminal typewriter",
  pixel: "8bit bit arcade",
  "blackletter medieval": "gothic fantasy tattoo",
  "expanded extended": "wide",
  "condensed narrow compressed": "narrow tall",
  "art-deco": "gatsby twenties 1920s deco art",
  "art-nouveau": "nouveau",
  "lunar-new-year": "lunar",
  "valentines-day": "love romantic valentine",
  halloween: "spooky horror scary",
  christmas: "xmas holiday festive",
})

const scriptWords: ReadonlyMap<string, string> = new Map([
  ["vietnam", "vietnamese"],
  ["viet", "vietnamese"],
  ["tet", "vietnamese"],
  ["russian", "cyrillic"],
  ["ukrainian", "cyrillic"],
  ["hindi", "devanagari"],
  ["chinese", "chinese-simplified"],
  ["taiwanese", "chinese-traditional"],
  ["cantonese", "chinese-traditional"],
])

const asOneWord = (query: string) =>
  plain(query)
    .replaceAll(/sans[ -]serif/g, "sans")
    .replaceAll(/simplified chinese|chinese simplified/g, "chinese")
    .replaceAll(/traditional chinese|chinese traditional/g, "taiwanese")
    .replaceAll("hong kong", "cantonese")

const kindWords = new Set(["sans", "serif", "slab", "mono", "monospace", "script", "blackletter", "pixel"])

const weightFeel = (weights: string): readonly (readonly [string, number])[] => [
  ...(/^[12]00/.test(weights) ? [["thin", 1] as const, ["light", 1] as const, ["hairline", 1] as const] : []),
  ...(weights.endsWith("900") ? [["black", named] as const, ["heavy", named] as const] : []),
  ...(weights.includes("-") ? [["variable", named] as const] : []),
]

const feelShown = 4
const named = 0.5
const popular = 0.25
const quality = 0.1

let held: readonly Entry[] | undefined
const entries = (): readonly Entry[] =>
  (held ??= rows.map((row, order) => {
    const [font = "", kind = "", drawn = "", weights = "", italic, scripts = "", tags = ""] = row.split("|")
    const feel = feelOf(tags)
    return {
      font,
      kind,
      feel: [...feel.keys()].slice(0, feelShown),
      weights,
      italic: italic !== "",
      scripts: scripts === "" ? [] : scripts.split(" "),
      tags: new Map([
        ...font
          .toLowerCase()
          .split(" ")
          .map((word) => [word, named] as const),
        [kind === "sans-serif" ? "sans" : kind, 1],
        ...weightFeel(weights),
        ...feel,
      ]),
      drawn: Number(drawn) / 100,
      order,
    }
  }))

let scriptsHeld: ReadonlySet<string> | undefined
const scriptsKnown = () => (scriptsHeld ??= new Set(entries().flatMap(({ scripts }) => scripts)))

const scriptOf = (word: Word) =>
  word.map((form) => (scriptsKnown().has(form) ? form : scriptWords.get(form))).find((script) => script !== undefined)

const typedScripts: readonly (readonly [RegExp, string])[] = [
  [/[ơưẠ-ỹ]/iu, "vietnamese"],
  [/[\p{Script=Hiragana}\p{Script=Katakana}]/u, "japanese"],
  [/\p{Script=Hangul}/u, "korean"],
  [/\p{Script=Cyrillic}/u, "cyrillic"],
  [/\p{Script=Arabic}/u, "arabic"],
  [/\p{Script=Thai}/u, "thai"],
  [/\p{Script=Hebrew}/u, "hebrew"],
  [/\p{Script=Greek}/u, "greek"],
  [/\p{Script=Devanagari}/u, "devanagari"],
]

const vietnameseWords = new Set(
  "cà phê quán trà báo cáo tài chính công gòn sài món bánh tiếng ngày năm nhà hàng cửa hội chào tháng đám đồng đêm đi đón đèn đá nghệ giới thiệu phòng khám áo dài học trường".split(
    " ",
  ),
)

export const scriptsTyped = (query: string): readonly string[] => {
  const read = asRead(query)
  const typed = typedScripts.filter(([letters]) => letters.test(read)).map(([, script]) => script)
  const words = read.toLowerCase().match(/\p{L}+/gu) ?? []
  if (typed.length === 0 && words.some((word) => vietnameseWords.has(word))) return ["vietnamese"]
  return typed.length === 0 && /\p{Script=Han}/u.test(read) ? ["chinese-simplified"] : typed
}

export const scriptsAsked = (query: string): readonly string[] => [
  ...new Set([...wordsOf(asOneWord(query)).flatMap((word) => scriptOf(word) ?? []), ...scriptsTyped(query)]),
]

export const writes = (name: string, scripts: readonly string[]) =>
  entries().some(({ font, scripts: written }) => font === name && scripts.every((script) => written.includes(script)))

const plainFamily = (family: string) =>
  family
    .toLowerCase()
    .replace(/(?:[\s_-]?(?:variable|var|vf|webfont|web|website|fallback))$/, "")
    .replace(/[^a-z0-9]/g, "")

export function fontNamed(family: string): string | undefined {
  const wanted = plainFamily(family.replace(/^__|_[0-9a-f]{6}$/gi, ""))
  return entries().find(({ font }) => plainFamily(font) === wanted)?.font
}

export function findFonts(query: string, count: number): readonly FoundFont[] {
  const fonts = entries()
  const needed = scriptsAsked(query)
  const words = wordsOf(asOneWord(query)).filter((word) => scriptOf(word) === undefined)
  const kinds = words.filter(([word = ""]) => kindWords.has(word))
  return fonts
    .filter(
      (font) =>
        needed.every((script) => font.scripts.includes(script)) &&
        kinds.every((kind) => feelFit(font.tags, [kind], meanings) > 0),
    )
    .map((font) => ({ font, fit: feelFit(font.tags, words, meanings) }))
    .filter(({ fit }) => fit > 0 || needed.length > 0)
    .map(({ font, fit }) => ({
      font,
      fit: fit + popular * (1 - Math.log(font.order + 1) / Math.log(fonts.length)) + quality * font.drawn,
    }))
    .toSorted((left, right) => right.fit - left.fit)
    .slice(0, count)
    .map(({ font: { font, kind, feel, weights, italic, scripts: written } }) => ({
      font,
      kind,
      feel,
      weights,
      italic,
      scripts: written,
    }))
}
