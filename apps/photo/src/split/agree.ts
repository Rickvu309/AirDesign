import type { Line } from "./kinds.ts"

const marked = /[àáảãạâăèéẻẽẹêìíỉĩịòóỏõọôơùúủũụưỳýỷỹỵđ]/iu
const vietnamese = /[ăđơưĂĐƠƯ\u1ea0-\u1ef9]/u
const mostlyApart = 0.22
const nearly = 0.08
const extraWords = 2
const mostChoices = 4
const surely = 0.9
const guessed = /(^|[^\p{L}\p{N}])Al($|[^\p{L}\p{N}])|\p{N}[OIl]|[OIl]\p{N}|I[Il]|(?:^|\s)\|\s?\p{L}/u

const sameInCapitals = /^(?:[cosuvwxz\s]{2,}|[COSUVWXZ\s]{2,})$/u

const maybeCapital = /(?:^|\s)l(?:an(?:$|\s)|[bcdfghkmnpqrstvwxz])/u
const maybeRound = /^[0oO]{2,}$|(?:^|\s)(?:IOS|Os)(?:$|\s)/u

export const isVietnamese = (texts: readonly string[]) => texts.some((text) => vietnamese.test(text.normalize("NFC")))

export const hasMarks = (text: string) => marked.test(text.normalize("NFC"))

export const isWeak = ({ text, weakest }: Line) =>
  weakest < surely ||
  [...text].length < 2 ||
  guessed.test(text) ||
  sameInCapitals.test(text) ||
  maybeRound.test(text) ||
  maybeCapital.test(text)

export const doubted = (line: Line, inVietnamese: boolean): boolean => {
  const text = line.text.normalize("NFC")
  return isWeak(line) || hasMarks(text) || (inVietnamese && text.normalize("NFD") !== text)
}

export const lettersOf = (text: string) => [...text.normalize("NFC").replace(/\s+/g, "")]

const plain = (letter: string) => {
  const own = letter.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  return own === "đ" ? "d" : own === "Đ" ? "D" : own
}
const isMarked = (letter: string) => plain(letter) !== letter
const digitsIn = (letters: readonly string[]) => letters.filter((letter) => /\p{N}/u.test(letter)).join("")
export const plainText = (text: string) => lettersOf(text).map(plain).join("").toLowerCase()

type Prices = { readonly mark: number; readonly size: number; readonly lost: number }
const usual: Prices = { mark: 0.1, size: 0.3, lost: 0.15 }
const free: Prices = { mark: 0, size: 0, lost: 0 }

function swapped(read: string, said: string, { mark, size }: Prices): number {
  if (read === said) return 0
  const [a, b] = [plain(read), plain(said)]
  if (a === b) return mark
  return a.toLowerCase() === b.toLowerCase() ? size : 1
}

function costOf(read: readonly string[], said: readonly string[], prices = usual): number {
  const missed = (letter: string) => (isMarked(letter) ? prices.lost : 1)
  let row = [0]
  for (const letter of said) row.push(row.at(-1)! + missed(letter))
  for (const letter of read) {
    const next = [row[0]! + 1]
    for (const [at, own] of said.entries())
      next.push(Math.min(row[at]! + swapped(letter, own, prices), row[at + 1]! + 1, next[at]! + missed(own)))
    row = next
  }
  return row.at(-1)!
}

export type Choice = { readonly text: string; readonly same: boolean; readonly near: "marks" | "letters" | "digits" }

type Entry = { readonly words: readonly string[]; readonly upTo: readonly number[] }

export type Choices = (text: string) => readonly Choice[]

export function choicesIn(said: readonly string[]): Choices {
  const entries = [...new Set(said)].map((entry): Entry => {
    const words = entry.normalize("NFC").split(/\s+/).filter(Boolean)
    const upTo = [0]
    for (const word of words) upTo.push(upTo.at(-1)! + [...word].length)
    return { words, upTo }
  })
  const known = new Map<string, readonly Choice[]>()
  const find = (text: string): readonly Choice[] => {
    const read = lettersOf(text)
    const [own, digits] = [read.join(""), digitsIn(read)]
    const most = text.split(/\s+/).length + extraWords
    const found = new Map<string, { readonly cost: number; readonly letters: readonly string[] }>()
    for (const { words, upTo } of entries)
      for (let from = 0; from < words.length; from += 1)
        for (let to = from + 1; to <= Math.min(words.length, from + most); to += 1) {
          const long = upTo[to]! - upTo[from]!
          if (long > read.length * 1.6 + 1) break
          if (long < read.length - 1) continue
          const said = words.slice(from, to).join(" ")
          if (found.has(said)) continue
          const letters = lettersOf(said)
          const cost = costOf(read, letters)
          if (cost <= mostlyApart * letters.length) found.set(said, { cost, letters })
        }
    const ranked = [...found].toSorted(([, a], [, b]) => a.cost / a.letters.length - b.cost / b.letters.length)
    const least = ranked[0] === undefined ? 0 : ranked[0][1].cost / ranked[0][1].letters.length
    return ranked
      .filter(([, { cost, letters }]) => cost / letters.length <= least + nearly)
      .slice(0, mostChoices)
      .map(([text, { letters }]) => ({
        text,
        same: letters.join("") === own,
        near: digitsIn(letters) !== digits ? "digits" : costOf(read, letters, free) === 0 ? "marks" : "letters",
      }))
  }
  return (text) => {
    const own = known.get(text) ?? find(text)
    known.set(text, own)
    return own
  }
}
