import { clamp, mix } from "../../pose/numbers.js"
import { type Letter, type Written } from "./letters.js"
import { moved } from "./respaced.js"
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

export function turned(before: Written, after: Written, time: number): readonly Rolled[] {
  if (time === 0) return before.letters.map((letter) => ({ letter, up: 0, seen: 1 }))
  if (time === 1) return after.letters.map((letter) => ({ letter, up: 0, seen: 1 }))
  const [old, fresh] = [wordsIn(before.letters), wordsIn(after.letters)]
  const { same, changed } = pairedWords(old.map(wordText), fresh.map(wordText))
  const partner = new Map([...same, ...changed].map(([from, to]) => [to, from]))
  const gone = new Set(old.keys())
  const seen: Rolled[] = []
  const carry = (from: Letter, to: Letter) => {
    const [x, y] = [mix(from.x, to.x, time) - to.x, before.rows[from.line]!.baseline - after.rows[to.line]!.baseline]
    seen.push({ letter: lifted(moved(to, x), y * (1 - time)), up: 0, seen: 1 })
  }
  const roll = (letters: readonly Letter[], along: number, way: "in" | "out") => {
    for (const [at, letter] of letters.entries()) {
      const own = eased(oneByOne(time, at, letters.length))
      const high = letter.run.size * rolls
      seen.push({
        letter: moved(letter, along),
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
  return seen
}
