import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { placeholderProblems } from "./placeholder-problems.js"
import { styles } from "./variables/index.js"

const theme = styles.find((style) => style.id === "consulting")!.theme

const wordsIn = (chars: string) => {
  const { doom: fold } = doom.doomFromTree({
    theme,
    slides: [
      {
        children: [
          {
            type: "shape" as const,
            props: {
              box: { x: 100, y: 100, w: 900, h: 60, rotation: 0, flipH: false, flipV: false },
              text: {
                chars,
                spans: [],
                paras: chars.split("\n").map(() => ({})),
                style: "body" as const,
                resize: "height",
                alignV: "top",
              },
            },
          },
        ],
      },
    ],
  })
  const checking = placeholderProblems(fold, [doom.slidesOf(fold)[0]!.id])
  let step = checking.next()
  while (step.done !== true) step = checking.next()
  return step.value.map(({ words }) => words)
}

const filler = "The Nordic stores grew margin through the year. ".repeat(140)

it("echoes a long bracketed placeholder as the words around its placeholder word, not the whole bracket", () => {
  const [words] = wordsIn(`[${"draft notes ".repeat(300)}TBD${" and more".repeat(300)}]`)
  expect(words).toBeDefined()
  expect(words!.length).toBeLessThanOrEqual(90)
  expect(words).toContain("TBD")
})

it.each([
  ["emoji", "\ud83d\ude00"],
  ["letters with combining accents", "a\u0301"],
])("cuts a long placeholder of %s between whole characters", (_, unit) => {
  const chars = `[${unit.repeat(100)}-TBD-${unit.repeat(100)}]`
  const [words] = wordsIn(chars)
  const end = chars.indexOf(words!) + words!.length
  expect(words).not.toMatch(/\p{Cs}/u)
  expect(words).not.toMatch(/^\p{M}/u)
  expect(chars.slice(end)).not.toMatch(/^\p{M}/u)
  expect(words).toContain("TBD")
})

it.each([
  ["opens with a long run of spaces", `${" ".repeat(3_000)}TODO`, "TODO"],
  ["is one long word", `$${"X".repeat(3_000)}`, "$XXX"],
  ["holds a long run of accents", `[TBD${"́".repeat(3_000)}${" more".repeat(100)}]`, "TBD"],
])("echoes a few words of a placeholder that %s", (_, chars, start) => {
  const [words] = wordsIn(chars)
  expect(words!.length).toBeGreaterThan(0)
  expect(words!.length).toBeLessThanOrEqual(120)
  expect(words).toContain(start)
})

const cases: readonly (readonly [string, string | undefined])[] = [
  ["[TBD]", "[TBD]"],
  ["Revenue [to be confirmed] in Q3", "[to be confirmed]"],
  ["Source: [Data source to be confirmed]", "[Data source to be confirmed]"],
  [`${filler}[insert chart here]`, "[insert chart here]"],
  [`${filler}\n  TODO: the numbers`, "  TODO"],
  [`${filler}\nYour logo here`, "Your logo here"],
  [`${filler} lorem ipsum`, "lorem"],
  [`${filler} $X.XM`, "$X.XM"],
  ["Click to add title", "Click to add title"],
  ['["quoted" TBD]', undefined],
  ["[TBD\n]", undefined],
  ["// TODO: later", undefined],
  ["Your team is here", undefined],
  ["Owner to be agreed", "Owner to be agreed"],
  ["Status\nNot yet researched", "Not yet researched"],
  ["The board has not yet decided", undefined],
  ["Terms to be agreed at the March board", undefined],
  ["Not yet tested", undefined],
]

it.each(cases.map(([chars, words], at) => ({ at, chars, words })))("finds $words in text $at", ({ chars, words }) => {
  expect(wordsIn(chars)[0]).toBe(words)
})
