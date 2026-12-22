import fc from "fast-check"
import { describe, expect, it } from "vitest"
import { allowance, chargeOf, openLedger, usage, type Command } from "./index.js"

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

const reserved = fc.record({
  id: turn,
  input: count,
  maxTokens: fc.nat(64_000),
  coldPrefix: count,
  search: fc.nat(5),
  searchOn: fc.boolean(),
  usOnly: fc.boolean(),
})

const prompt = (tokens: number) =>
  fc
    .nat(tokens)
    .chain((write5m) =>
      fc
        .nat(tokens - write5m)
        .chain((read) => fc.nat(tokens - write5m - read).map((input) => ({ input, write5m, read }))),
    )

const billed = reserved.chain((hold) =>
  fc.record({
    hold: fc.constant(hold),
    bill: fc.record({
      id: fc.constant(hold.id),
      prompt: prompt(hold.input),
      write1h: fc.nat(hold.coldPrefix),
      output: fc.nat(hold.maxTokens),
      search: fc.nat(hold.search),
      searchOn: fc.constant(hold.searchOn),
      usOnly: fc.constant(hold.usOnly),
    }),
  }),
)

describe("a turn's reserve", () => {
  it("covers what the turn settles whenever its prompt and answer fit the reserved tokens, however the prompt splits between input, cache writes and cache reads", () => {
    fc.assert(
      fc.property(fc.nat(allowance), billed, (spent, { hold, bill: { prompt, ...rest } }) => {
        const bill = { ...rest, ...prompt }
        const opened = usage({ ...openLedger(), spent }, { command: "reserve", ...hold })
        fc.pre(opened.accepted)
        const settled = usage(opened.ledger, { command: "settle", ...bill })
        expect(settled.accepted).toBe(true)
        const charged = settled.ledger.spent - spent
        expect(charged).toBeLessThanOrEqual(opened.ledger.open?.hold ?? 0)
        expect(charged).toBe(chargeOf(bill))
      }),
      { numRuns: 500 },
    )
  })
})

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
