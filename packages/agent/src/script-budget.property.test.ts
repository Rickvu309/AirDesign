import fc from "fast-check"
import { expect, it } from "vitest"

import { resultChars, scriptLimits } from "./budget.js"
import { scriptPool, type Operation } from "./script-pool.js"

const none: Operation = async () => ({ ok: true, value: null })
const scripts = scriptPool([])
const cutNote = `… (cut at ${resultChars.toLocaleString("en")} characters)`

type Plan = {
  readonly prints: readonly { readonly chars: number; readonly times: number }[]
  readonly end: { readonly kind: "value" | "throw" | "throwName"; readonly chars: number }
}

const sizes = fc.oneof(fc.integer({ min: 0, max: 40 }), fc.integer({ min: 0, max: 30_000 }))

const plan: fc.Arbitrary<Plan> = fc.record({
  prints: fc.array(fc.record({ chars: sizes, times: fc.integer({ min: 1, max: 30 }) }), { maxLength: 4 }),
  end: fc.record({ kind: fc.constantFrom("value", "throw", "throwName"), chars: sizes }),
}) as fc.Arbitrary<Plan>

const scriptOf = ({ prints, end }: Plan) =>
  [
    ...prints.map(
      ({ chars, times }) => `for (let i = 0; i < ${String(times)}; i++) print("p".repeat(${String(chars)}))`,
    ),
    end.kind === "value"
      ? `"v".repeat(${String(end.chars)})`
      : end.kind === "throw"
        ? `throw new Error("t".repeat(${String(end.chars)}))`
        : `throw { name: "n".repeat(${String(end.chars)}), message: "m" }`,
  ].join("\n")

it("keeps every print and thrown word within its budget, and keeps all of them when they fit", async () => {
  await fc.assert(
    fc.asyncProperty(plan, async (each) => {
      const end = await scripts.run({ account: "budget", script: scriptOf(each), operation: none, ms: 10_000 })
      const printed = each.prints.flatMap(({ chars, times }) => Array.from({ length: times }, () => "p".repeat(chars)))
      const logs = end.logs ?? []
      const kept = logs.filter((line) => !line.startsWith("Logs were cut"))
      expect(kept.reduce((sum, line) => sum + line.length, 0)).toBeLessThanOrEqual(resultChars + 1)
      expect(logs.length).toBeLessThanOrEqual(scriptLimits.logs + 2)
      const fits = printed.length <= scriptLimits.logs && printed.join("").length <= resultChars
      if (fits) expect(logs).toEqual(printed)
      else expect(logs.at(-1)).toMatch(/^Logs were cut at /)
      if (each.end.kind === "value") {
        expect(end).toMatchObject({ ok: true, result: "v".repeat(each.end.chars) })
        return
      }
      if (end.ok) throw new Error("a thrown script ended well")
      const words = (each.end.kind === "throw" ? end.message : end.name) ?? ""
      expect(words.length).toBeLessThanOrEqual(resultChars + cutNote.length)
      const letter = each.end.kind === "throw" ? "t" : "n"
      expect(words).toBe(
        each.end.chars <= resultChars ? letter.repeat(each.end.chars) : `${letter.repeat(resultChars)}${cutNote}`,
      )
    }),
    { numRuns: 30 },
  )
}, 60_000)
