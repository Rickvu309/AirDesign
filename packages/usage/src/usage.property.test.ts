import fc from "fast-check"
import { describe, expect, it } from "vitest"
import { allowance, askCeiling, askCost, chargeOf, openLedger, usage, type Command } from "./index.js"

const turn = fc.constantFrom("one", "two")
const count = fc.nat(200_000)
const model = fc.constantFrom("claude-haiku-5-5", "claude-opus-5-5", "claude-sonnet-5-6")
const counted = {
  id: turn,
  model,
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
    model,
    input: count,
    maxTokens: fc.nat(64_000),
    coldPrefix: count,
    search: fc.nat(5),
    searchOn: fc.boolean(),
    usOnly: fc.boolean(),
  }),
  fc.record({ command: fc.constant("settle" as const), ...counted }),
  fc.record({ command: fc.constant("stop" as const), ...counted }),
  fc.record({ command: fc.constant("charge" as const), cost: fc.nat(700_000_000) }),
  fc.record({ command: fc.constant("release" as const), id: turn }),
  fc.constant({ command: "monday" } as const),
  fc.constant({ command: "outside" } as const),
)

const reserved = fc.record({
  id: turn,
  model,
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
      model: fc.constant(hold.model),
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

const asked = fc
  .record({
    model,
    prompt: fc.nat(300_000),
    maxTokens: fc.nat(64_000),
  })
  .chain((ask) =>
    fc.record({
      ask: fc.constant(ask),
      prompt: prompt(ask.prompt),
      output: fc.nat(ask.maxTokens),
    }),
  )

describe("a model ask's ceiling", () => {
  it("covers what the ask bills at the called model's own prices whenever its prompt and answer fit the ceiling, however the prompt splits", () => {
    fc.assert(
      fc.property(asked, ({ ask, prompt, output }) => {
        const bill = { ...prompt, output, write1h: 0 }
        expect(askCost(ask.model, bill)).toBeLessThanOrEqual(askCeiling(ask.model, ask.prompt, ask.maxTokens))
      }),
      { numRuns: 1_000 },
    )
  })

  it("prices a Haiku ask at Haiku's rates, which rise fivefold past a 100,000-token prompt, and any other model at the list rates", () => {
    const tokens = { input: 2_000, output: 500, write5m: 0, write1h: 0, read: 0 }
    expect(askCost("claude-haiku-5-5", tokens)).toBe(2_000 * 100 + 500 * 500)
    expect(askCost("claude-haiku-5-5", { ...tokens, input: 100_001 })).toBe(100_001 * 500 + 500 * 2_500)
    expect(askCost("claude-opus-5-5", tokens)).toBe(
      chargeOf({ ...tokens, model: "claude-opus-5-5", search: 0, searchOn: false, usOnly: false }),
    )
    expect(askCeiling("claude-haiku-5-5", 2_000, 8_000)).toBe(2_000 * 125 + 8_000 * 500)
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
