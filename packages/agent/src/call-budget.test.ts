import { CallBudgetError } from "@airdesign/taste"
import { withinBudget } from "@airdesign/taste/testing"
import { expect, it } from "vitest"

import { budgeted, budgetOf, CallRefused, handBackIfDrawn, helped, owedRest, unlessRefused } from "./call-budget.js"

const threadMs = () => {
  const { user, system } = process.threadCpuUsage()
  return (user + system) / 1000
}

const drawing = (ms: number) =>
  withinBudget("bar", () => {
    const end = threadMs() + ms
    while (threadMs() < end);
  })

const turn = () => new Promise<void>((resolve) => setImmediate(resolve))
const limits = { stretchMs: 20, callMs: 70 }

it("refuses a drawing that would start once one stretch of the thread has drawn its share, and stays refused", async () => {
  await turn()
  await budgeted(async () => {
    drawing(25)
    expect(() => drawing(1)).toThrow(CallBudgetError)
    expect(() => unlessRefused()).toThrow(CallRefused)
    await turn()
    expect(() => drawing(1)).toThrow(CallBudgetError)
  }, limits)
})

it("gives every stretch its own share once the thread is handed back, up to the call's total", async () => {
  await turn()
  await budgeted(async () => {
    for (let at = 0; at < 3; at += 1) {
      drawing(25)
      await turn()
    }
    expect(() => drawing(1)).toThrow(CallBudgetError)
  }, limits)
})

it("never charges one call's drawing to another call", async () => {
  await turn()
  await budgeted(async () => {
    drawing(25)
    expect(() => drawing(1)).toThrow(CallBudgetError)
  }, limits)
  await turn()
  await budgeted(async () => {
    drawing(5)
    unlessRefused()
  }, limits)
})

it("rests after a long stretch of drawing as long as it drew, so a caller that needs many turns finishes meanwhile", async () => {
  await turn()
  let turns = 0
  const other = async () => {
    for (; turns < 50; turns += 1) await turn()
  }
  await budgeted(
    async () => {
      drawing(150)
      const waiting = other()
      await handBackIfDrawn()
      expect(turns).toBe(50)
      await waiting
    },
    { stretchMs: 1_000, callMs: 5_000 },
  )
})

it("never lets two calls' long stretches run back to back: each waits out the rest another call owes the thread", async () => {
  await turn()
  let turns = 0
  let done = false
  const other = (async () => {
    for (; !done; turns += 1) await turn()
  })()
  const started: { readonly call: string; readonly turns: number }[] = []
  const heavy = (call: string) =>
    budgeted(
      async () => {
        for (let at = 0; at < 3; at += 1) {
          await owedRest()
          started.push({ call, turns })
          drawing(120)
          await handBackIfDrawn()
        }
      },
      { stretchMs: 1_000, callMs: 5_000 },
    )
  await Promise.all([heavy("a"), heavy("b"), heavy("c")])
  done = true
  await other
  expect(started).toHaveLength(9)
  for (let at = 1; at < started.length; at += 1) expect(started[at]!.turns).toBeGreaterThan(started[at - 1]!.turns)
})

it("adds up a script's helper calls on one clock, rests after each, and refuses the next once they pass the total", async () => {
  let clock = 0
  const budget = budgetOf({ stretchMs: 1_000, callMs: 50 }, () => clock)
  const work = (ms: number) => () => {
    clock += ms
    return clock
  }
  let turns = 0
  let done = false
  const other = (async () => {
    for (; !done; turns += 1) await turn()
  })()
  await helped(budget, work(20))
  expect(turns).toBeGreaterThan(1)
  await helped(budget, work(30))
  await expect(helped(budget, work(1))).rejects.toThrow(CallBudgetError)
  expect(clock).toBe(50)
  await helped(
    budgetOf({ stretchMs: 1_000, callMs: 50 }, () => clock),
    work(1),
  )
  done = true
  await other
})
