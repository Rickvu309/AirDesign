import fc from "fast-check"
import { expect, it } from "vitest"

import { type LimitKind, admit, emptyLog } from "./admit.js"

const limits = {
  deck: [5, 60_000],
  tool: [300, 300_000],
  turn: [120, 300_000],
  template: [10, 3_600_000],
  logo: [120, 3_600_000],
  client: [20, 3_600_000],
} as const
const accountTools = 600

type Ask = { readonly kind: LimitKind; readonly agent: string; readonly after: number }

const ask: fc.Arbitrary<Ask> = fc.record({
  kind: fc.constantFrom<LimitKind>(
    "deck",
    "tool",
    "tool",
    "tool",
    "tool",
    "tool",
    "turn",
    "template",
    "logo",
    "client",
  ),
  agent: fc.constantFrom("a", "a", "b", "c"),
  after: fc.oneof(
    { weight: 3000, arbitrary: fc.integer({ min: 0, max: 10 }) },
    { weight: 1, arbitrary: fc.constantFrom(60_000, 300_000, 3_600_000) },
    { weight: 1, arbitrary: fc.integer({ min: 0, max: 400_000 }) },
  ),
})

it("admits exactly the asks under every limit in their window, and names when a refused ask would pass", () => {
  fc.assert(
    fc.property(fc.array(ask, { minLength: 800, maxLength: 1600, size: "max" }), (asks) => {
      const kept: { kind: LimitKind; agent: string; at: number }[] = []
      let log = emptyLog()
      let now = 1_000_000
      for (const each of asks) {
        now += each.after
        const [limit, window] = limits[each.kind]
        const inWindow = kept.filter((event) => event.kind === each.kind && now - event.at < window)
        const own = each.kind === "tool" ? inWindow.filter((event) => event.agent === each.agent) : inWindow
        const expected = own.length < limit && (each.kind !== "tool" || inWindow.length < accountTools)
        const answer = admit(log, each.kind, now, each.kind === "tool" ? each.agent : undefined)
        expect(answer.ok).toBe(expected)
        if (answer.ok) {
          kept.push({ kind: each.kind, agent: each.agent, at: now })
          log = answer.log
          continue
        }
        const blocking = own.length >= limit ? own : inWindow
        expect(answer.resetsAt).toBe(Math.min(...blocking.map((event) => event.at)) + window)
        expect(answer.resetsAt).toBeGreaterThan(now)
        log = answer.log
      }
    }),
    { numRuns: 60, endOnFailure: true },
  )
}, 60_000)
