import { expect, it } from "vitest"

import { forgiven } from "./forgiven.js"

it("cuts a label that is too long and drops a run that names nothing", () => {
  const call = { deck: "a", script: "1" }
  expect(forgiven({ ...call, summary: "The orders", runId: "run-1" })).toEqual({
    ...call,
    summary: "The orders",
    runId: "run-1",
  })
  expect(forgiven({ ...call, summary: ` ${"é".repeat(90)}`, runId: "" })).toEqual({ ...call, summary: "é".repeat(80) })
  expect(forgiven("get()")).toBe("get()")
})
