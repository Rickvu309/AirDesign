import { resolveVariables } from "@airdesign/doom"
import fc from "fast-check"
import { expect, it } from "vitest"

import { keysOf } from "./tree/index.js"
import { BlockPropertyError, block, blocks, formats, style, styles, variablesOf } from "./index.js"
import { variableLayersOf } from "./variables/index.js"
import { sampleOf } from "./testing/samples.js"

const { theme } = style("consulting")!
const size = formats[0]!.size

it("draws a funnel exactly when its known counts never rise from stage to stage", () => {
  fc.assert(
    fc.property(fc.array(fc.option(fc.nat({ max: 1000 }), { nil: null }), { minLength: 3, maxLength: 6 }), (counts) => {
      const given = counts.map((count, at) => ({ name: `Stage ${String(at + 1)}`, count }))
      const known = counts.filter((count) => count !== null)
      const narrows = known.every((count, at) => at === 0 || count <= known[at - 1]!)
      let refusedStages = false
      try {
        block("funnel", { stages: given }, { theme, size })
      } catch (error) {
        if (!(error instanceof BlockPropertyError && error.field === "stages")) throw error
        refusedStages = true
      }
      expect(refusedStages).toBe(!narrows)
    }),
    { numRuns: 150 },
  )
})

it("gives every label its own key and keeps earlier keys when a label is appended", () => {
  const label = fc.oneof(fc.constantFrom("", " ", "Revenue", "Revenue ", "North  America", "1"), fc.string())
  fc.assert(
    fc.property(fc.array(label, { maxLength: 12 }), label, (labels, added) => {
      const keys = keysOf(labels)
      expect(new Set(keys).size).toBe(labels.length)
      expect(keysOf([...labels, added]).slice(0, labels.length)).toEqual(keys)
    }),
    { numRuns: 300 },
  )
})

const named = blocks().map(({ name }) => name)
const narrowBoxes = fc.record({
  name: fc.constantFrom(...named),
  across: fc.double({ min: 0, max: 1, noNaN: true }),
})

it("advises a width that the block then draws at", () => {
  let advised = 0
  fc.assert(
    fc.property(narrowBoxes, ({ name, across }) => {
      const variables = variablesOf(theme, size)
      const listed = blocks(variables, theme).find((each) => each.name === name)!
      const widest = Number(variables["layout.region.body.w"])
      const w = Math.round(listed.minimum.w + across * Math.max(0, widest - listed.minimum.w))
      const room = listed.minimum.h === undefined ? { w } : { w, h: listed.minimum.h }
      let wider: number | undefined
      try {
        block(name, sampleOf(name), { theme, size, room })
        return
      } catch (error) {
        if (!(error instanceof BlockPropertyError && error.field === "box")) return
        wider = Number(/at least (\d+) px wide/.exec(error.message)?.[1] ?? Number.NaN)
      }
      if (Number.isNaN(wider)) return
      advised += 1
      expect(() => block(name, sampleOf(name), { theme, size, room: { ...room, w: wider } })).not.toThrow()
    }),
    { numRuns: 80 },
  )
  expect(advised).toBeGreaterThan(0)
}, 60_000)

const looks = styles.flatMap((each) => formats.map((format) => ({ theme: each.theme, size: format.size })))

it("reads the same variables for a theme as a fresh resolve, whatever was read before", () => {
  fc.assert(
    fc.property(
      fc.array(fc.tuple(fc.constantFrom(...looks), fc.boolean()), { minLength: 1, maxLength: 8 }),
      (reads) => {
        for (const [look, copied] of reads) {
          const given = copied ? (JSON.parse(JSON.stringify(look.theme)) as typeof look.theme) : look.theme
          expect(variablesOf(given, look.size)).toEqual(resolveVariables(variableLayersOf(given, look.size)).variables)
        }
      },
    ),
    { numRuns: 40 },
  )
})
