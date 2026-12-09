import { expect, it } from "vitest"

import { doomFromTree } from "../history/index.js"
import { measureWith } from "../layout/index.js"
import { textFromMarkdown } from "../model/index.js"
import { noPlaceholders, redactDeck, redactDeckSteps } from "../redact/index.js"
import { plainTheme, spot } from "../testing/doom-fixtures-art.js"
import { seededDraw, testVocabulary } from "../testing/placeholder-vocabulary.js"
import { rules } from "../testing/problem-rules.js"

const options = (seed: number) => ({
  keepImages: false,
  measure: measureWith({}),
  rules,
  once: "template-steps",
  author: { kind: "person" as const, id: "template" },
  vocabulary: testVocabulary,
  draw: seededDraw(seed),
  variables: new Set<string>(),
  fonts: { served: () => true, fallback: { heading: "Geist", body: "Inter" } },
})

it("redacts a deck one slide's layout at a time, to the same template", () => {
  const slides = 6
  const deck = doomFromTree({
    theme: plainTheme,
    slides: Array.from({ length: slides }, (_, at) => ({
      children: [
        {
          type: "shape" as const,
          props: { box: spot(100, 100, 600, 80), text: textFromMarkdown(`Acme revenue grew ${String(at)}%`, "body") },
        },
      ],
    })),
  }).doom
  const steps = redactDeckSteps(deck, noPlaceholders, options(3))
  let yielded = 0
  let step = steps.next()
  while (step.done !== true) {
    yielded += 1
    step = steps.next()
  }
  expect(yielded).toBeGreaterThanOrEqual(2 * slides)
  expect(step.value).toEqual(redactDeck(deck, noPlaceholders, options(3)))
})

it("gives a heavy slide's layout, label placement and overflow check separate steps, to the same template", () => {
  const deck = doomFromTree({
    theme: plainTheme,
    slides: [
      {
        children: Array.from({ length: 600 }, (_, at) => ({
          type: "shape" as const,
          props: { box: spot(100 + (at % 3), 100, 6, 40), text: textFromMarkdown("ab ".repeat(11), "body") },
        })),
      },
    ],
  }).doom
  const steps = redactDeckSteps(deck, noPlaceholders, options(5))
  let yielded = 0
  let step = steps.next()
  while (step.done !== true) {
    yielded += 1
    step = steps.next()
  }
  expect(yielded).toBeGreaterThanOrEqual(9)
  expect(step.value).toEqual(redactDeck(deck, noPlaceholders, options(5)))
})
