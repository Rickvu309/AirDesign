import { CallBudgetError } from "@airdesign/taste"
import { withinBudget } from "@airdesign/taste/testing"
import { expect, it } from "vitest"

import { budgeted, CallRefused, handBackIfDrawn, unlessRefused } from "./call-budget.js"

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
