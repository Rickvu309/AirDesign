import {
  type Doom,
  type NodeId,
  childrenOf,
  deckOf,
  familyOf,
  propOf,
  type Text,
  textLooks,
  type Theme,
} from "@airdesign/doom"

export type LetterOne = {
  readonly node: NodeId
  readonly code: "letter-one"
  readonly font: string
  readonly number: string
  readonly instead: string
}

const drawsLetterOne: ReadonlySet<string> = new Set([
  "Almendra",
  "Almendra Display",
  "Balthazar",
  "Benne",
  "Cinzel Decorative",
  "Cormorant Garamond",
  "Fanwood Text",
  "Goudy Bookletter 1911",
  "Habibi",
  "IM Fell Double Pica",
  "IM Fell Double Pica SC",
  "IM Fell DW Pica",
  "IM Fell DW Pica SC",
  "IM Fell English",
  "IM Fell English SC",
  "IM Fell French Canon",
  "IM Fell French Canon SC",
  "IM Fell Great Primer",
  "IM Fell Great Primer SC",
  "Inknut Antiqua",
  "Italiana",
  "Jacques Francois",
  "Jacques Francois Shadow",
  "Linden Hill",
  "Radley",
  "Rufina",
  "Sedan",
  "Sorts Mill Goudy",
  "Tagesschrift",
  "Vollkorn",
])

const lining = "Inter"
const phoneDigits = 7
const aloneDigits = 3
const mostShown = 32

const numbers = /(?<!(?:^|\P{L})\p{L}|\d)\d+(?:[.,: \u00a0-]\d+)*/gu
const thousands = /\d[.,]\d{3}(?!\d)/u
const years = /^(?!1[89]00[ .])(?:1\d|20)\d\d(?:[- ](?:1\d|20)\d\d)*$/u
const date = /^(?:\d\d?([.-])\d\d?\1\d{2,4}|\d{4}([.-])\d\d?\2\d\d?|\d\d?\.\d\d-\d\d?\.\d\d)$/u
const money = /^\s?(?:\p{Sc}|đ(?!\p{L}))/u
const digitsIn = (words: string) => words.replace(/\D/gu, "").length

function actedOn(chars: string, number: string, at: number, alone: boolean): boolean {
  const priced = /\p{Sc}\s?$/u.test(chars.slice(Math.max(0, at - 2), at)) || money.test(chars.slice(at + number.length))
  if (priced) return true
  if (number.includes(":") || years.test(number) || date.test(number)) return false
  const digits = digitsIn(number)
  return thousands.test(number) || digits >= phoneDigits || (alone && digits >= aloneDigits)
}

function numberIn(text: Text, theme: Theme): Pick<LetterOne, "font" | "number"> | undefined {
  const { chars, spans } = text
  const looks = textLooks(text, theme)
  const alone = digitsIn(chars) * 2 >= chars.replace(/\s/gu, "").length
  for (const { 0: number, index } of chars.matchAll(numbers)) {
    if (!actedOn(chars, number, index, alone)) continue
    for (let at = number.indexOf("1"); at >= 0; at = number.indexOf("1", at + 1)) {
      const { font, italic } = looks.at(spans.findIndex(({ end }) => index + at < end))!
      const family = familyOf(font)
      if (!italic && drawsLetterOne.has(family)) return { font: family, number: number.slice(0, mostShown) }
    }
  }
  return undefined
}

export function letterOnes(doom: Doom, slides: readonly NodeId[]): readonly LetterOne[] {
  const { theme } = deckOf(doom)
  const instead =
    [theme.fonts.body, theme.fonts.heading].map(familyOf).find((font) => !drawsLetterOne.has(font)) ?? lining
  const found: LetterOne[] = []
  const walk = (id: NodeId) => {
    for (const child of childrenOf(doom, id)) {
      if (propOf(child, "hidden") === true || propOf(child, "origin") !== undefined) continue
      const text = propOf(child, "text")
      const number = text === undefined || !text.chars.includes("1") ? undefined : numberIn(text, theme)
      if (number !== undefined) found.push({ node: child.id, code: "letter-one", ...number, instead })
      walk(child.id)
    }
  }
  slides.forEach(walk)
  return found
}
