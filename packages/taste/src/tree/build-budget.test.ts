import { afterEach, describe, expect, it } from "vitest"

import {
  BuildBudgetError,
  buildSteps,
  callBudgetsFrom,
  CallBudgetError,
  spendBuild,
  stepsLeft,
  unlessSpent,
  withinBudget,
} from "./build-budget.js"
import { stepsOf } from "./build-budget.js"

describe("a block build runs inside one budget of counted steps", () => {
  it("refuses a build that passes the budget, naming the block", () => {
    const { work, refused } = stepsOf("bar", () => spendBuild(buildSteps + 1))
    expect(work).toBe(buildSteps + 1)
    expect(refused).toBeInstanceOf(BuildBudgetError)
    expect(refused?.field).toBe("block")
    expect(refused?.message).toBe(
      "bar: drawing this took more than 6,000,000 steps, the most one block may take. Use fewer items or shorter text, or split it into two blocks.",
    )
  })

  it("counts a build inside another against the outer budget", () => {
    const { work } = stepsOf("outer", () => {
      spendBuild(10)
      withinBudget("inner", () => spendBuild(5))
    })
    expect(work).toBe(15)
  })

  it("opens a budget for a build started outside one", () => {
    expect(stepsLeft()).toBe(Number.POSITIVE_INFINITY)
    expect(() => withinBudget("table", () => spendBuild(buildSteps + 1))).toThrow(BuildBudgetError)
    expect(withinBudget("table", () => stepsLeft())).toBe(buildSteps)
  })

  it("keeps what advice finds unless the budget runs out", () => {
    const advice = stepsOf("bar", () => {
      expect(unlessSpent(() => "wider", undefined)).toBe("wider")
      const spent = () => {
        spendBuild(buildSteps * 2)
        return "advice"
      }
      expect(unlessSpent(spent, "spent")).toBe("spent")
    })
    expect(advice.refused).toBeUndefined()
  })
})

describe("every block build asks the call that runs it", () => {
  afterEach(() => {
    callBudgetsFrom(() => undefined)
  })

  it("asks before the build and tells after it, once for a build and the builds inside it", () => {
    const heard: string[] = []
    callBudgetsFrom(() => ({ building: () => heard.push("building"), built: () => heard.push("built") }))
    withinBudget("outer", () => withinBudget("inner", () => spendBuild(5)))
    expect(heard).toEqual(["building", "built"])
  })

  it("keeps the plain refusal when the call refuses the advice that follows it", () => {
    callBudgetsFrom(() => ({
      building: () => {
        throw new CallBudgetError("This call draws more blocks than one call may.")
      },
      built: () => undefined,
    }))
    expect(unlessSpent(() => withinBudget("bar", () => "wider"), "plain")).toBe("plain")
  })
})
