import fc from "fast-check"
import { expect, it } from "vitest"

import { doomFromTree } from "../history/index.js"
import { resolveSlideChecked, resolveSlideSteps, solveLayout } from "../layout/index.js"
import { measure, plainTheme } from "../testing/doom-fixtures-art.js"
import { lineOf, shapeOf, treeOf } from "../testing/labelled-slides.js"

it("lays a slide out one top layer at a time to what it lays out at once, stopped or not", { timeout: 120_000 }, () => {
  fc.assert(
    fc.property(
      fc.array(shapeOf, { minLength: 1, maxLength: 20 }),
      fc.array(lineOf, { minLength: 1, maxLength: 40 }),
      fc.constantFrom(Number.POSITIVE_INFINITY, 2_000, 20_000),
      (shapes, lines, limit) => {
        const grown = doomFromTree({ theme: plainTheme, slides: [{ children: treeOf(shapes, lines) }] })
        const slide = grown.slides[0]!
        const boxes = solveLayout(grown.doom, slide, measure)
        const whole = resolveSlideChecked(grown.doom, slide, measure, boxes, { limit })
        const steps = resolveSlideSteps(grown.doom, slide, measure, boxes, { limit })
        const spent: number[] = []
        let step = steps.next()
        while (step.done !== true) {
          spent.push(step.value)
          step = steps.next()
        }
        expect(step.value).toEqual(whole)
        expect(spent).toEqual(spent.toSorted((a, b) => a - b))
        expect(spent.length).toBeLessThanOrEqual(grown.doom.children.get(slide)?.length ?? 0)
      },
    ),
    { numRuns: 150 },
  )
})
