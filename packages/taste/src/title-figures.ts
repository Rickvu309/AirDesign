export type Figure = {
  readonly said: string
  readonly value: number
  readonly unit: string
  readonly step: number
  readonly words: boolean
  readonly digits: string
}

const scales: Readonly<Record<string, number>> = {
  k: 1e3,
  K: 1e3,
  thousand: 1e3,
  M: 1e6,
  mn: 1e6,
  million: 1e6,
  B: 1e9,
  bn: 1e9,
  billion: 1e9,
  T: 1e12,
  tn: 1e12,
  trillion: 1e12,
}

const units: Readonly<Record<string, string>> = {
  "%": "%",
  percent: "%",
  "per cent": "%",
  x: "x",
  "×": "x",
  times: "x",
  pp: "pp",
  points: "pp",
  "percentage point": "pp",
  "percentage points": "pp",
  bps: "bps",
}

const digitFigure =
  /(?<![\p{L}\p{N}.,])(?<sign>[~≈+−-]\s?)?(?<cur>[$€£¥])?\s?(?<num>\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(?![.,]?\d)(?:\s?(?<scale>trillion|billion|million|thousand|tn|bn|mn|[KMBT](?![\p{L}])|k(?![\p{L}])))?(?:\s?(?<unit>%|percentage points?\b|per cent\b|percent\b|×(?!\s?\d)|x(?![\p{L}]|\s?\d)|times\b|pp\b|points\b|bps\b|[kMGT]Wh?\b|USD\b|EUR\b|GBP\b))?/gu

const fractions: Readonly<Record<string, number>> = {
  half: 50,
  "a third": 100 / 3,
  "one third": 100 / 3,
  "two thirds": 200 / 3,
  "a quarter": 25,
  "one quarter": 25,
  "three quarters": 75,
  "a fifth": 20,
  "one fifth": 20,
  halved: 50,
  ...Object.fromEntries(
    ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine"].map((count, at) => [
      `${count} tenths`,
      (at + 1) * 10,
    ]),
  ),
}

const multiples: Readonly<Record<string, number>> = {
  twice: 2,
  double: 2,
  doubled: 2,
  doubles: 2,
  doubling: 2,
  triple: 3,
  tripled: 3,
  triples: 3,
  tripling: 3,
  quadrupled: 4,
  ...Object.fromEntries(
    ["two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"].map((count, at) => [
      `${count} times`,
      at + 2,
    ]),
  ),
}

const qualifiers: Readonly<Record<string, string>> = {
  nearly: "~",
  almost: "~",
  about: "~",
  around: "~",
  roughly: "~",
  "close to": "~",
  "more than": ">",
  over: ">",
  "less than": "<",
  under: "<",
}

const alternation = (words: Iterable<string>) =>
  [...words]
    .toSorted((a, b) => b.length - a.length)
    .join("|")
    .replaceAll(" ", "\\s+")

const wordFigure = new RegExp(
  `(?<![\\p{L}-])(?:(?<qualifier>${alternation(Object.keys(qualifiers))})\\s+)?(?<word>${alternation([...Object.keys(fractions), ...Object.keys(multiples)])})(?![\\p{L}-])`,
  "giu",
)

const notFigures = /^(?:first|second|latter|former|each|other)$/iu
const halfOf = /^\s*(?:-|\s)(?:year|time|day|hour|century|decade)/iu

function wordFigures(text: string): readonly (Figure & { readonly at: number })[] {
  return [...text.matchAll(wordFigure)].flatMap((match) => {
    const word = match.groups!.word!.toLowerCase().replaceAll(/\s+/gu, " ")
    const before =
      text
        .slice(Math.max(0, match.index - 12), match.index)
        .trim()
        .split(/\s+/u)
        .at(-1) ?? ""
    const after = text.slice(match.index + match[0].length, match.index + match[0].length + 12)
    if (word === "half" && (notFigures.test(before) || halfOf.test(after))) return []
    const share = fractions[word]
    const times = multiples[word]
    const value = share ?? times!
    const unit = share === undefined ? "x" : "%"
    const mark = qualifiers[(match.groups!.qualifier ?? "").toLowerCase().replaceAll(/\s+/gu, " ")] ?? ""
    const digits = `${mark}${String(Math.round(value))}${unit}`
    return [{ said: match[0], value, unit, step: unit === "%" ? 1 : 0.1, words: true, digits, at: match.index }]
  })
}

function stepOf(num: string, scale: number): number {
  const decimals = num.split(".")[1]?.length ?? 0
  return 10 ** -decimals * scale
}

const anyDigit = /\d/u
const anyLetter = /\p{L}/u
const joined = /^\s?(?:to|-|–)\s?$/u
const starts = /\bfrom\s$/iu
const grouped = /\d\s$/u
const group = /^\d{3}$/u
const year = /^(?:19|20)\d\d$/u

type Read = Figure & { readonly at: number; readonly end: number; readonly bare: boolean }

function read(text: string, match: RegExpExecArray): Read {
  const { cur, num, scale, unit } = match.groups!
  const named = unit === undefined ? undefined : (units[unit.toLowerCase()] ?? unit)
  const times = scale === undefined ? 1 : scales[scale]!
  const said = match[0].trim()
  const at = match.index + match[0].indexOf(said)
  const before = text.slice(Math.max(0, at - 2), at)
  return {
    said,
    value: Number(num!.replaceAll(",", "")) * times,
    unit: `${cur ?? ""}${named ?? ""}`,
    step: stepOf(num!, times),
    words: false,
    digits: said,
    at,
    end: at + said.length,
    bare:
      (cur === undefined && named === undefined && (scale === undefined || scale.length === 1)) ||
      (group.test(num!) && grouped.test(before)),
  }
}

export function figuresIn(text: string, given = false): readonly Figure[] {
  const words = anyLetter.test(text) ? wordFigures(text) : []
  if (!anyDigit.test(text)) return words
  const all = [...text.matchAll(digitFigure)].map((match) => read(text, match))
  const pairs = (a: Read | undefined, b: Read | undefined) =>
    a !== undefined &&
    b !== undefined &&
    joined.test(text.slice(a.end, b.at)) &&
    ((a.bare && !year.test(a.said)) || a.unit === b.unit)
  const opens = (a: Read) => starts.test(text.slice(Math.max(0, a.at - 5), a.at))
  const digits = all.flatMap(({ end: _end, bare, ...figure }, at) => {
    const self = all[at]!
    if (bare && !given) return []
    if (opens(self) || pairs(self, all[at + 1])) return []
    const before = all[at - 1]
    return !pairs(before, self) || opens(before!) ? [figure] : []
  })
  return [...digits, ...words].toSorted((a, b) => a.at - b.at).map(({ at: _, ...figure }) => figure)
}

const wordSlack = 0.2

export function sameFigure(a: Figure, b: Figure): boolean {
  if (a.unit !== b.unit) return false
  const apart = Math.abs(Math.abs(a.value) - Math.abs(b.value))
  const worded = [a, b].find(({ words }) => words)
  return worded === undefined ? apart <= 1e-9 * Math.abs(a.value) : apart <= wordSlack * worded.value
}

export function roundsTo(figure: Figure, to: Figure): boolean {
  if (figure.unit !== to.unit) return false
  const rounded = Math.round(Math.abs(figure.value) / to.step) * to.step
  return Math.abs(rounded - Math.abs(to.value)) <= to.step * 1e-6
}

export const claimOf = (figures: readonly Figure[]): Figure | undefined =>
  figures.find(({ words }) => !words) ?? figures[0]
