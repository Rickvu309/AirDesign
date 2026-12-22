import { describe, expect, it } from "vitest"
import { allowance, openLedger, usage } from "./index.js"

describe("usage", () => {
  it("charges one of each token and one search", () => {
    const reserved = usage(openLedger(), {
      command: "reserve",
      id: "row",
      model: "claude-opus-5-5",
      input: 1,
      maxTokens: 1,
      coldPrefix: 1,
      search: 1,
      searchOn: true,
      usOnly: false,
    })
    expect(reserved.accepted).toBe(true)
    const settled = usage(reserved.ledger, {
      command: "settle",
      id: "row",
      model: "claude-opus-5-5",
      input: 1,
      output: 1,
      write5m: 1,
      write1h: 1,
      read: 1,
      search: 1,
      searchOn: true,
      usOnly: false,
    })
    expect(settled.accepted).toBe(true)
    expect(settled.ledger.spent).toBe(10_037_200)

    const reservedUs = usage(openLedger(), {
      command: "reserve",
      id: "row",
      model: "claude-opus-5-5",
      input: 1,
      maxTokens: 1,
      coldPrefix: 1,
      search: 1,
      searchOn: true,
      usOnly: true,
    })
    expect(reservedUs.accepted).toBe(true)
    const settledUs = usage(reservedUs.ledger, {
      command: "settle",
      id: "row",
      model: "claude-opus-5-5",
      input: 1,
      output: 1,
      write5m: 1,
      write1h: 1,
      read: 1,
      search: 1,
      searchOn: true,
      usOnly: true,
    })
    expect(settledUs.accepted).toBe(true)
    expect(settledUs.ledger.spent).toBe(10_040_920)
  })

  it("holds the reserve on the open turn and clears both together", () => {
    const reserved = usage(openLedger(), {
      command: "reserve",
      id: "row",
      model: "claude-opus-5-5",
      input: 1,
      maxTokens: 0,
      coldPrefix: 0,
      search: 0,
      searchOn: false,
      usOnly: false,
    })
    expect(reserved.ledger.open).toEqual({ turn: "row", hold: 5_000 })
    const released = usage(reserved.ledger, { command: "release", id: "row" })
    expect(released.ledger.open).toBeNull()
  })

  it("charges a settled turn what it cost, but never past the allowance, when it bills more tokens than it reserved", () => {
    const turn = {
      command: "reserve",
      id: "row",
      model: "claude-opus-5-5",
      input: 10,
      maxTokens: 1,
      coldPrefix: 0,
      search: 0,
      searchOn: false,
      usOnly: false,
    } as const
    const cost = {
      command: "settle",
      id: "row",
      model: "claude-opus-5-5",
      input: 0,
      output: 1,
      write5m: 12,
      write1h: 0,
      read: 0,
      search: 0,
      searchOn: false,
      usOnly: false,
    } as const
    const roomy = usage(openLedger(), turn).ledger
    expect(roomy.open).toEqual({ turn: "row", hold: 70_000 })
    expect(usage(roomy, cost).ledger.spent).toBe(80_000)
    const nearly = usage({ ...openLedger(), spent: allowance - 70_000 }, turn).ledger
    expect(nearly.open).toEqual({ turn: "row", hold: 70_000 })
    expect(usage(nearly, cost).ledger.spent).toBe(allowance)
  })
})

describe("a stopped turn", () => {
  const reserve = {
    command: "reserve",
    id: "row",
    model: "claude-opus-5-5",
    input: 1,
    maxTokens: 1,
    coldPrefix: 0,
    search: 0,
    searchOn: false,
    usOnly: false,
  } as const
  const stop = (id: string, input: number, output: number) =>
    ({
      command: "stop",
      id,
      model: "claude-opus-5-5",
      input,
      output,
      write5m: 0,
      write1h: 0,
      read: 0,
      search: 0,
      searchOn: false,
      usOnly: false,
    }) as const

  it("is charged what it reported, never more than its reserve, and closes", () => {
    const reserved = usage(openLedger(), reserve).ledger
    expect(reserved.open).toEqual({ turn: "row", hold: 25_000 })
    expect(usage(reserved, stop("row", 0, 1))).toEqual({
      accepted: true,
      ledger: { ...reserved, spent: 20_000, open: null },
    })
    expect(usage(reserved, stop("row", 1, 1)).ledger.spent).toBe(24_000)
    expect(usage(reserved, stop("row", 9, 9)).ledger.spent).toBe(25_000)
  })

  it("is charged once, and a stop of another turn changes nothing", () => {
    const reserved = usage(openLedger(), reserve).ledger
    expect(usage(reserved, stop("other", 1, 1))).toEqual({ accepted: false, ledger: reserved })
    const stopped = usage(reserved, stop("row", 1, 1)).ledger
    expect(usage(stopped, stop("row", 1, 1))).toEqual({ accepted: false, ledger: stopped })
    expect(usage(stopped, { ...stop("row", 1, 1), command: "settle" })).toEqual({ accepted: false, ledger: stopped })
  })
})

it("holds and charges a Sonnet 5.6 turn at Sonnet's prices", () => {
  const free = { search: 0, searchOn: false, usOnly: false }
  const turn = { id: "row", model: "claude-sonnet-5-6", ...free }
  const held = usage(openLedger(), { command: "reserve", ...turn, input: 100, maxTokens: 10, coldPrefix: 0 }).ledger
  expect(held.open?.hold).toBe(100 * 2_500 + 10 * 10_000)
  const tokens = { input: 5, output: 7, write5m: 11, write1h: 13, read: 17 }
  expect(usage(held, { command: "settle", ...turn, ...tokens }).ledger.spent).toBe(
    5 * 2_000 + 7 * 10_000 + 11 * 2_500 + 13 * 4_000 + 17 * 100,
  )
})

describe("a Haiku turn", () => {
  const free = { search: 0, searchOn: false, usOnly: false } as const
  const reserve = (input: number) =>
    ({
      command: "reserve",
      id: "row",
      model: "claude-haiku-5-5",
      input,
      maxTokens: 1_000,
      coldPrefix: 0,
      ...free,
    }) as const
  const settle = (input: number, write5m: number, read: number) =>
    ({
      command: "settle",
      id: "row",
      model: "claude-haiku-5-5",
      input,
      output: 1_000,
      write5m,
      write1h: 0,
      read,
      ...free,
    }) as const

  it("holds and charges Haiku's prices, not the list prices", () => {
    const held = usage(openLedger(), reserve(20_000)).ledger
    expect(held.open?.hold).toBe(20_000 * 125 + 1_000 * 500)
    expect(usage(held, settle(1_000, 4_000, 15_000)).ledger.spent).toBe(
      1_000 * 100 + 4_000 * 125 + 15_000 * 10 + 1_000 * 500,
    )
  })

  it("costs five times more once its prompt passes 100,000 tokens, counting cache reads and writes", () => {
    const held = usage(openLedger(), reserve(100_001)).ledger
    expect(held.open?.hold).toBe(100_001 * 625 + 1_000 * 2_500)
    expect(usage(held, settle(1, 0, 99_999)).ledger.spent).toBe(100 + 99_999 * 10 + 1_000 * 500)
    expect(usage(held, settle(1, 40_000, 60_000)).ledger.spent).toBe(500 + 40_000 * 625 + 60_000 * 50 + 1_000 * 2_500)
  })
})
