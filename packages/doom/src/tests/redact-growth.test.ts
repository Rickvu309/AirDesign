import fc from "fast-check"
import { expect, it } from "vitest"

import { layoutProblems } from "../findings/index.js"
import { doomFromTree } from "../history/index.js"
import { measure, plainTheme } from "../testing/doom-fixtures-art.js"
import { lineOf, shapeOf, treeOf } from "../testing/labelled-slides.js"
import { privacyCorpus } from "../testing/privacy-corpus.js"
import { rules } from "../testing/problem-rules.js"
import { overflowsOf } from "../redact/index.js"
import type { Doom, NodeId } from "../model/index.js"

const overflows = (doom: Doom, slide: NodeId) =>
  layoutProblems(doom, [slide], measure, rules).filter(({ code }) => code === "overflow")

it("finds the same overflows without placing line labels, on every corpus slide", () => {
  for (const deck of privacyCorpus)
    for (const slide of deck.slides)
      expect(overflowsOf(deck.doom, slide, measure, rules)).toEqual(overflows(deck.doom, slide))
})

it("finds the same overflows without placing line labels, on crowded labelled slides", { timeout: 120_000 }, () => {
  fc.assert(
    fc.property(
      fc.array(shapeOf, { minLength: 1, maxLength: 20 }),
      fc.array(lineOf, { minLength: 1, maxLength: 40 }),
      (shapes, lines) => {
        const grown = doomFromTree({ theme: plainTheme, slides: [{ children: treeOf(shapes, lines) }] })
        const slide = grown.slides[0]!
        expect(overflowsOf(grown.doom, slide, measure, rules)).toEqual(overflows(grown.doom, slide))
      },
    ),
    { numRuns: 150 },
  )
})
