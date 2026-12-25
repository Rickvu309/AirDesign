import type { ModelMessage } from "@airdesign/catalog"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { openKeptTurns } from "./kept-turns.js"

const said = (text: string): readonly ModelMessage[] => [{ role: "user", content: text }]
const more = [{ role: "assistant", content: [{ type: "text", text: "Done." }] }, ...said("Again")]
const tail = (after: unknown) => ({ deck: "deck", ask: "ask", after, messages: more })

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

it("joins the kept messages and the new ones, and passes a whole conversation through untouched", () => {
  const kept = openKeptTurns()
  kept.keep("one", "a@example.com", { messages: said("First") })
  expect(kept.whole("a@example.com", tail("one"))).toEqual({
    deck: "deck",
    ask: "ask",
    messages: [...said("First"), ...more],
  })
  const whole = { deck: "deck", messages: said("First") }
  expect(kept.whole("a@example.com", whole)).toBe(whole)
})

it("gives another account, an unknown id and a malformed id the same answer", () => {
  const kept = openKeptTurns()
  kept.keep("one", "a@example.com", { messages: said("Private") })
  for (const [account, after] of [
    ["b@example.com", "one"],
    ["a@example.com", "two"],
    ["a@example.com", undefined],
    ["a@example.com", ["one"]],
    ["a@example.com", "__proto__"],
  ] as const)
    expect(kept.whole(account, tail(after))).toBeUndefined()
})

it("lets go of a conversation after its time", () => {
  const kept = openKeptTurns({ keepFor: 1000 })
  kept.keep("one", "a@example.com", { messages: said("First") })
  vi.advanceTimersByTime(999)
  expect(kept.whole("a@example.com", tail("one"))).toBeDefined()
  vi.advanceTimersByTime(1)
  expect(kept.whole("a@example.com", tail("one"))).toBeUndefined()
})

it("keeps an account's last four turns, and lets the oldest go first when all accounts pass the byte cap", () => {
  const kept = openKeptTurns({ bytes: 5000 })
  const holds = (account: string, id: string) => kept.whole(account, tail(id)) !== undefined
  for (const id of ["1", "2", "3", "4", "5"]) kept.keep(id, "a@example.com", { messages: said("x") })
  expect(["1", "2", "3", "4", "5"].map((id) => holds("a@example.com", id))).toEqual([false, true, true, true, true])
  kept.keep("b1", "b@example.com", { messages: said("y".repeat(3000)) })
  kept.keep("b2", "b@example.com", { messages: said("y".repeat(3000)) })
  expect(holds("a@example.com", "5")).toBe(false)
  expect([holds("b@example.com", "b1"), holds("b@example.com", "b2")]).toEqual([false, true])
  kept.keep("a6", "a@example.com", { messages: said("x") })
  expect([holds("b@example.com", "b2"), holds("a@example.com", "a6")]).toEqual([true, true])
})

it("counts what a conversation takes in memory: two bytes a letter in Vietnamese, and each small list whole", () => {
  const holdsBoth = (messages: readonly unknown[]) => {
    const kept = openKeptTurns({ bytes: 10_000 })
    for (const id of ["1", "2"]) kept.keep(id, "a@example.com", { messages })
    return kept.whole("a@example.com", tail("1")) !== undefined
  }
  expect(holdsBoth(said("a".repeat(3000)))).toBe(true)
  expect(holdsBoth(said("\u1ea1".repeat(3000)))).toBe(false)
  expect(holdsBoth([{ role: "assistant", content: Array.from({ length: 200 }, () => [1]) }])).toBe(false)
})
