import { loadFontLayout } from "@airdesign/fonts"
import { beforeAll, expect, it } from "vitest"

import { drawnAt } from "./catalog/index.js"
import { block, style } from "./index.js"
import { BuildBudgetError, drawnLayers } from "./tree/index.js"
import { stepsOf } from "./tree/testing.js"

const { theme } = style("consulting")!
const wide = { w: 24_200, h: 1_080 }
const widest = { w: 100_000, h: 100_000 }
const room = { w: 22_000, h: 600 }

const steps = (count: number) => Array.from({ length: count }, (_, at) => [`s${String(at)}`, at % 2 === 0 ? 3 : -2])
const rows = (count: number) => Array.from({ length: count }, (_, at) => [`r${String(at)}`, at + 1])

const planted = [
  { block: "waterfall", props: { steps: steps(998) } },
  { block: "column", props: { rows: rows(3_700) } },
  { block: "bar", props: { rows: rows(3_700) } },
  { block: "column", props: { rows: rows(8_000) } },
]

beforeAll(async () => {
  await loadFontLayout()
})

it.for(planted)(
  "refuses redrawing a planted $block of more layers than one drawing holds as its parts are made, before laying it out",
  (origin) => {
    const { work, refused } = stepsOf(origin.block, () =>
      drawnAt(structuredClone(origin) as never, { theme, size: wide } as never, room),
    )
    expect(refused).toBeInstanceOf(BuildBudgetError)
    expect(refused?.message.startsWith(`${origin.block}: `)).toBe(true)
    expect(work).toBeLessThan(drawnLayers * 2)
  },
)

it.for([
  { name: "waterfall", props: { steps: steps(3_922) }, size: widest, said: /^waterfall: drawing this took more than/u },
  { name: "column", props: { rows: rows(3_700) }, size: wide, said: /^column: rows has 3,700 items, .*; \d+ fit\./u },
])(
  "refuses an insert of a $name list too long to draw in the words for a block too big, without laying out the whole list",
  ({ name, props, size, said: words }) => {
    let said = ""
    const { work } = stepsOf(name, () => {
      try {
        block(name, props, { theme, size })
      } catch (error) {
        said = (error as Error).message
        throw error
      }
    })
    expect(said).toMatch(words)
    expect(work).toBeLessThan(drawnLayers * 2)
  },
)
