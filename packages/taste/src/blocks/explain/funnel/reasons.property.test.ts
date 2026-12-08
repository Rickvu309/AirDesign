import type * as doom from "@airdesign/doom"
import fc from "fast-check"
import { expect, it } from "vitest"

import { BlockPropertyError, block, formats, style } from "../../../index.js"

const { theme } = style("consulting")!
const size = formats[0]!.size

const drawnText = (node: doom.TreeNode): string[] => {
  const own = (node.props as { text?: { chars?: string } | string }).text
  const chars = typeof own === "string" ? own : own?.chars
  return [...(chars ? [chars] : []), ...((node.children ?? []) as doom.TreeNode[]).flatMap(drawnText)]
}

const stages = fc
  .tuple(
    fc.uniqueArray(fc.integer({ min: 1, max: 50_000 }), { minLength: 3, maxLength: 5 }),
    fc.array(fc.constantFrom("", "  ", "No budget", "Lost to a rival", "No fit"), { minLength: 5, maxLength: 5 }),
  )
  .map(([counts, reasons]) =>
    counts
      .toSorted((a, b) => b - a)
      .map((count, at) => ({ name: `Stage ${String(at + 1)}`, count, reason: `${reasons[at]!} ${String(at + 1)}` })),
  )
  .chain((list) =>
    fc
      .array(fc.boolean(), { minLength: list.length, maxLength: list.length })
      .map((blank) => list.map((stage, at) => (blank[at] ? { ...stage, reason: "" } : stage))),
  )

it("refuses a reason on a funnel's first stage, which loses nothing, by naming that stage, and draws every later stage's reason", () => {
  const seen = { refused: 0, drawn: 0 }
  fc.assert(
    fc.property(stages, (given) => {
      const first = given[0]!.reason.trim() !== ""
      let tree: doom.TreeNode | undefined
      try {
        tree = block("funnel", { stages: given }, { theme, size })
      } catch (error) {
        if (!(error instanceof BlockPropertyError)) throw error
        expect(first, error.message).toBe(true)
        expect(error.field).toBe("stages")
        expect(error.message).toContain(`"${given[0]!.name}" is the first stage`)
        seen.refused += 1
        return
      }
      expect(first, `the first stage's reason "${given[0]!.reason}" was drawn`).toBe(false)
      const text = drawnText(tree).join("\n")
      for (const { reason } of given.slice(1)) if (reason.trim() !== "") expect(text).toContain(reason.trim())
      seen.drawn += 1
    }),
    { numRuns: 120 },
  )
  expect(seen.refused).toBeGreaterThan(0)
  expect(seen.drawn).toBeGreaterThan(0)
})
