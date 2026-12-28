import { clamp, mix } from "../../pose/numbers.js"
import { type Letter, type Written } from "./letters.js"
import { moved } from "./respaced.js"
import { rowsBetween } from "./broken.js"
import { endsOf, pairedWords } from "./same.js"
import { wordsIn, wordText } from "./said.js"

export type Rolled = { readonly letter: Letter; readonly up: number; readonly seen: number }

const rolls = 0.92
const overlap = 0.6

const lifted = (letter: Letter, by: number): Letter =>
  by === 0 ? letter : { ...letter, glyphs: letter.glyphs.map((glyph) => ({ ...glyph, y: glyph.y + by })) }

const oneByOne = (time: number, at: number, count: number) => {
  const each = count < 2 ? 0 : overlap / (count - 1)
  return clamp((clamp(time) - at * each) / (1 - (count < 2 ? 0 : overlap)))
}

const eased = (time: number) => time * time * (3 - 2 * time)

type Turned = { readonly rolled: readonly Rolled[]; readonly rows: Written["rows"] }

const still = ({ letters, rows }: Written): Turned => ({
  rolled: letters.map((letter) => ({ letter, up: 0, seen: 1 })),
  rows,
})

export function turned(before: Written, after: Written, time: number): Turned {
  if (time === 0) return still(before)
  if (time === 1) return still(after)
  const rows = rowsBetween(before.rows, after.rows, time)
  const [old, fresh] = [wordsIn(before.letters), wordsIn(after.letters)]
  const { same, changed } = pairedWords(old.map(wordText), fresh.map(wordText))
  const partner = new Map([...same, ...changed].map(([from, to]) => [to, from]))
  const gone = new Set(old.keys())
  const seen: Rolled[] = []
  const riding = (letter: Letter, of: Written) =>
    lifted(letter, rows[letter.line]!.baseline - of.rows[letter.line]!.baseline)
  const carry = (from: Letter, to: Letter) => {
    seen.push({ letter: riding(moved(to, mix(from.x, to.x, time) - to.x), after), up: 0, seen: 1 })
  }
  const roll = (letters: readonly Letter[], along: number, way: "in" | "out") => {
    for (const [at, letter] of letters.entries()) {
      const own = eased(oneByOne(time, at, letters.length))
      const high = letter.run.size * rolls
      seen.push({
        letter: riding(moved(letter, along), way === "in" ? after : before),
        up: way === "in" ? high * (1 - own) : -high * own,
        seen: way === "in" ? own : 1 - own,
      })
    }
  }
  for (const [to, word] of fresh.entries()) {
    const from = partner.get(to)
    if (from === undefined) {
      roll(word, 0, "in")
      continue
    }
    gone.delete(from)
    const own = old[from]!
    const level = own[0]?.line === word[0]?.line
    const pairs = level
      ? endsOf(
          own.map(({ text }) => text),
          word.map(({ text }) => text),
        )
      : []
    for (const [one, other] of pairs) carry(own[one]!, word[other]!)
    const [left, stays] = [new Set(pairs.map(([one]) => one)), new Set(pairs.map(([, other]) => other))]
    const along = (word[0]?.x ?? 0) - (own[0]?.x ?? 0)
    roll(
      own.filter((_, at) => !left.has(at)),
      level ? along * time : 0,
      "out",
    )
    roll(
      word.filter((_, at) => !stays.has(at)),
      level ? -along * (1 - time) : 0,
      "in",
    )
  }
  for (const from of gone) roll(old[from]!, 0, "out")
  return { rolled: seen, rows }
}
