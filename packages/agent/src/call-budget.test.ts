import { CallBudgetError } from "@airdesign/taste"
import { withinBudget } from "@airdesign/taste/testing"
import { expect, it } from "vitest"

import { budgeted, CallRefused, unlessRefused } from "./call-budget.js"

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
