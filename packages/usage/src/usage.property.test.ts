import fc from "fast-check"
import { describe, expect, it } from "vitest"
import { allowance, openLedger, usage, type Command } from "./index.js"

const turn = fc.constantFrom("one", "two")
const count = fc.nat(200_000)
const counted = {
  id: turn,
  input: count,
  output: count,
  write5m: count,
  write1h: count,
  read: count,
  search: fc.nat(5),
  searchOn: fc.boolean(),
  usOnly: fc.boolean(),
}

const command: fc.Arbitrary<Command> = fc.oneof(
  fc.record({
    command: fc.constant("reserve" as const),
    id: turn,
    input: count,
    maxTokens: fc.nat(64_000),
    coldPrefix: count,
    search: fc.nat(5),
    searchOn: fc.boolean(),
    usOnly: fc.boolean(),
  }),
  fc.record({ command: fc.constant("settle" as const), ...counted }),
  fc.record({ command: fc.constant("stop" as const), ...counted }),
  fc.record({
    command: fc.constant("charge" as const),
    input: count,
    output: count,
    write5m: count,
    write1h: count,
    read: count,
    search: fc.nat(5),
    searchOn: fc.boolean(),
    usOnly: fc.boolean(),
  }),
  fc.record({ command: fc.constant("release" as const), id: turn }),
  fc.constant({ command: "monday" } as const),
  fc.constant({ command: "outside" } as const),
)

describe("the weekly allowance", () => {
  it("is never passed, and a stopped turn is never charged more than it held, whatever it reports", () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.nat(allowance),
          fc.nat(700_000_000).map((room) => allowance - room),
        ),
        fc.array(command, { maxLength: 30 }),
        (spent, commands) => {
          let ledger = { ...openLedger(), spent }
          for (const each of commands) {
            const before = ledger
            ledger = usage(ledger, each).ledger
            expect(ledger.spent + (ledger.open?.hold ?? 0)).toBeLessThanOrEqual(allowance)
            if (each.command === "stop") expect(ledger.spent - before.spent).toBeLessThanOrEqual(before.open?.hold ?? 0)
          }
        },
      ),
      { numRuns: 300 },
    )
  })
})
