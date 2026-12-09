import fc from "fast-check"
import { expect, it } from "vitest"

import { doomFromTree } from "../history/index.js"
import { resolveSlideChecked, solveLayout } from "../layout/index.js"
import { measure, plainTheme } from "../testing/doom-fixtures-art.js"
import { lineOf, shapeOf, treeOf } from "../testing/labelled-slides.js"

it("places every line label where checking every box would, in the same order", { timeout: 120_000 }, () => {
  fc.assert(
    fc.property(
      fc.array(shapeOf, { minLength: 1, maxLength: 20 }),
      fc.array(lineOf, { minLength: 1, maxLength: 40 }),
      (shapes, lines) => {
        const laid = (everyBox: boolean) => {
          const grown = doomFromTree({ theme: plainTheme, slides: [{ children: treeOf(shapes, lines) }] })
          const slide = grown.slides[0]!
          const boxes = solveLayout(grown.doom, slide, measure)
          return resolveSlideChecked(grown.doom, slide, measure, boxes, { everyBox }).layers
        }
        expect(laid(false)).toEqual(laid(true))
      },
    ),
    { numRuns: 150 },
  )
})
