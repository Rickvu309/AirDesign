import { expect } from "@playwright/test"
import { test } from "./api-stack"

test("hosted Aira keeps its weekly cap of 4 dollars and its country check", async ({ stack }) => {
  const { airaRoutes } = await import("../../packages/catalog/src/index.ts")
  const { hostedAiraFaults } = await import("../../tooling/deploy/hosted-aira.mjs")
  const answer = await stack.post(airaRoutes.usage.path, {}, await stack.signIn())
  const faults = hostedAiraFaults(answer) as string[]
  expect(faults, faults.join(" ")).toEqual([])
})
