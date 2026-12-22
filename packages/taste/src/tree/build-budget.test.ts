import { afterEach, describe, expect, it } from "vitest"

import {
  BuildBudgetError,
  buildSteps,
  callBudgetsFrom,
  CallBudgetError,
  drawnLayers,
  layerMade,
  oneDrawing,
  spendBuild,
  stepsLeft,
  unlessSpent,
  wholeDrawing,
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

  it("gives advice half the budget, and the build what is left", () => {
    const { work, refused } = stepsOf("bar", () => {
      const search = () => {
        for (;;) spendBuild(1_000)
      }
      expect(unlessSpent(search, "spent")).toBe("spent")
      spendBuild(buildSteps * 0.4)
    })
    expect(refused).toBeUndefined()
    expect(work).toBeLessThan(buildSteps)
  })
})

describe("one drawing of a block holds at most drawnLayers layers", () => {
  const made = (count: number) => () => {
    for (let at = 0; at < count; at += 1) layerMade()
  }

  it("refuses a drawing as its layer past the most is made, naming the block, and spends a step for each", () => {
    let reached = 0
    const { work, refused } = stepsOf("waterfall", () =>
      oneDrawing(() => {
        for (; reached < drawnLayers * 2; reached += 1) layerMade()
      }),
    )
    expect(refused).toBeInstanceOf(BuildBudgetError)
    expect(refused?.message.startsWith("waterfall: ")).toBe(true)
    expect(reached).toBe(drawnLayers)
    expect(work).toBe(drawnLayers)
  })

  it("counts each drawing of a build on its own, and the drawings inside one as part of it", () => {
    expect(stepsOf("calendar", () => [1, 2, 3].forEach(() => oneDrawing(made(drawnLayers)))).refused).toBeUndefined()
    const inside = stepsOf("small-multiples", () =>
      oneDrawing(() => {
        oneDrawing(made(drawnLayers / 2))
        made(drawnLayers / 2 + 1)()
      }),
    )
    expect(inside.refused).toBeInstanceOf(BuildBudgetError)
  })

  it("refuses a whole drawing of more layers before it is laid out", () => {
    expect(stepsOf("fill", () => wholeDrawing(drawnLayers)).refused).toBeUndefined()
    expect(stepsOf("column", () => wholeDrawing(drawnLayers + 1)).refused?.message.startsWith("column: ")).toBe(true)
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
