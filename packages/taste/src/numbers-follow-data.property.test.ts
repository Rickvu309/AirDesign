import fc from "fast-check"
import { expect, it } from "vitest"

import { dataOf } from "./testing/printed-numbers.js"
import {
  caseOf,
  defaultPropSets,
  drawingOf,
  kitBlocks,
  numbersApart,
  totalsApart,
  type Drawing,
} from "./testing/truth.js"

const names = kitBlocks()

const misprinted = (props: object, drawing: Drawing) => numbersApart(props as never, drawing.texts)
const totalled = (drawing: Drawing) =>
  totalsApart(drawing.texts, (whole) => drawing.marks.filter(({ name }) => name.endsWith(` in ${whole}`)).length)

const printing = names.filter((name) =>
  defaultPropSets(name).some((props) => {
    const drawing = drawingOf(name, props)
    return (
      drawing !== undefined &&
      dataOf(props).some(({ label }) => label.some((text) => drawing.texts.get(text)?.length === 1))
    )
  }),
)
const totalling = names.filter((name) =>
  defaultPropSets(name).some((props) =>
    [...(drawingOf(name, props)?.texts.keys() ?? [])].some((text) => text.startsWith("Total: ")),
  ),
)

it("holds every kit block that prints a value it was given, or a total over its parts", () => {
  console.info(
    `numbers-follow-data covers ${String(printing.length)} of ${String(names.length)} blocks: ${printing.join(", ")}`,
  )
  console.info(`totals-follow-parts covers ${String(totalling.length)} blocks: ${totalling.join(", ")}`)
  expect(printing.length).toBeGreaterThanOrEqual(1)
  expect(totalling.length).toBeGreaterThanOrEqual(1)
})

it("prints every value a block was given as that value, under the block's own rounding", () => {
  fc.assert(
    fc.property(caseOf(printing), ({ block, props }) => {
      const drawing = drawingOf(block, props)
      if (drawing !== undefined) expect(misprinted(props, drawing)).toEqual([])
    }),
    { numRuns: 40 },
  )
})

it("prints a total in its parts' unit and decimals, equal to the sum of the parts it prints", () => {
  fc.assert(
    fc.property(caseOf(totalling), ({ block, props }) => {
      const drawing = drawingOf(block, props)
      if (drawing !== undefined) expect(totalled(drawing)).toEqual([])
    }),
    { numRuns: 40 },
  )
})
