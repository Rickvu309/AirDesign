import fc from "fast-check"
import { expect, it } from "vitest"

import { Patterns, graphemeCount, leaks, plainText, secretsOf } from "../redact/index.js"
import { testVocabulary } from "../testing/placeholder-vocabulary.js"

const common = new Set(testVocabulary.common)
const marks = ["見", "本", "資", "料", "ア", "イ", "ウ", "a", "B", " ", "𠀋", "\ud840", "1", "ー"]
const piece = fc.array(fc.constantFrom(...marks), { maxLength: 14 }).map((each) => each.join(""))

const patternsOf = (list: readonly string[]) => {
  const patterns = new Patterns()
  for (const each of list) patterns.add(each)
  return patterns
}

it("finds a pattern exactly when searching the text for each pattern would", { timeout: 60_000 }, () => {
  fc.assert(
    fc.property(fc.array(piece, { maxLength: 30 }), fc.array(piece, { maxLength: 20 }), (list, texts) => {
      const patterns = patternsOf(list)
      for (const text of texts) expect(patterns.contains(text)).toBe(list.some((each) => text.includes(each)))
    }),
    { numRuns: 20_000, seed: 3248 },
  )
})

const runsOf = (chars: readonly string[]) =>
  [/\p{Script=Katakana}{3,}/gu, /\p{Script=Han}{3,}/gu].flatMap((pattern) =>
    chars.flatMap((each) => plainText(each).match(pattern) ?? []),
  )

const searched = (given: readonly string[], reported: readonly string[], candidate: string): boolean => {
  const plain = plainText(candidate)
  const lower = plain.toLowerCase()
  const secrets = secretsOf(given, [], common)
  const phrases = reported
    .map((each) => plainText(each).trim().toLowerCase())
    .filter((each) => graphemeCount(each) >= 3)
  return (
    leaks(candidate, { ...secrets, runs: patternsOf([]), phrases: patternsOf([]) }) ||
    runsOf(given).some((run) => plain.includes(run)) ||
    phrases.some((phrase) => lower.includes(phrase))
  )
}

it("says a placeholder leaks exactly when searching it for every run and phrase would", { timeout: 60_000 }, () => {
  const words = fc.array(fc.constantFrom(...marks, "Ｂ", "ｱｲｳ", "​", "見本資料", "アイウエ"), { maxLength: 12 })
  fc.assert(
    fc.property(
      fc.array(
        words.map((each) => each.join("")),
        { maxLength: 8 },
      ),
      fc.array(
        words.map((each) => each.join("")),
        { maxLength: 6 },
      ),
      fc.array(
        words.map((each) => each.join("")),
        { maxLength: 10 },
      ),
      (given, reported, candidates) => {
        const secrets = secretsOf(given, reported, common)
        for (const candidate of candidates) expect(leaks(candidate, secrets)).toBe(searched(given, reported, candidate))
      },
    ),
    { numRuns: 5_000, seed: 3274 },
  )
})

const pool = [..."見本資料計画報告項目説明内容成果目標方針市場顧客事業製品価値"]
const drawn = (length: number, draw: () => number) =>
  Array.from({ length }, () => pool[Math.floor(draw() * pool.length)]).join("")

function seeded(seed: number) {
  let state = seed
  return () => {
    state = (Math.imul(state, 1_103_515_245) + 12_345) >>> 0
    return (state >>> 8) / 16_777_216
  }
}

it(
  "reads each character of a placeholder a bounded number of times however many runs the deck holds",
  { timeout: 60_000 },
  () => {
    const draw = seeded(11)
    const text = drawn(100_000, draw)
    for (const count of [1_000, 100_000]) {
      const runs = new Patterns()
      for (const a of pool) for (const b of pool) for (const c of pool) runs.add(`${a}${b}${c}ウ`)
      for (let at = 0; at < count; at += 1) runs.add(`${pool[at % pool.length]!}${drawn(3 + (at % 60), draw)}ウ`)
      runs.steps = 0
      expect(runs.contains(text)).toBe(false)
      expect(runs.steps).toBeLessThanOrEqual(8 * text.length)
    }
  },
)

it(
  "stops walking a placeholder that shares long starts with the runs and searches each run, with the same answer",
  { timeout: 60_000 },
  () => {
    const longest = "見".repeat(2_666)
    const cases: readonly (readonly [readonly string[], string, boolean])[] = [
      [[longest], "見".repeat(2_665), false],
      [[longest, "見見見本"], `${"見".repeat(2_000)}本`, true],
      [Array.from({ length: 400 }, (_, at) => `${"見".repeat(at + 3)}本`), "見".repeat(2_665), false],
    ]
    for (const [runs, text, found] of cases) {
      const patterns = patternsOf(runs)
      expect(patterns.contains(text)).toBe(found)
      expect(patterns.steps).toBeLessThanOrEqual(16 * text.length + 1)
    }
    const repeated = fc
      .tuple(fc.integer({ min: 3, max: 300 }), fc.constantFrom("", "本", "ア", "見本"))
      .map(([count, tail]) => `${"見".repeat(count)}${tail}`)
    fc.assert(
      fc.property(fc.array(repeated, { maxLength: 20 }), fc.array(repeated, { maxLength: 10 }), (list, texts) => {
        const patterns = patternsOf(list)
        for (const text of texts) expect(patterns.contains(text)).toBe(list.some((each) => text.includes(each)))
      }),
      { numRuns: 2_000, seed: 3286 },
    )
  },
)
