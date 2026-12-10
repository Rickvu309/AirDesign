import { expect } from "@playwright/test"
import { test } from "./api-stack"

test("hosted Aira keeps its weekly cap of 4 dollars and its country check", async ({ stack }) => {
  const { airaRoutes } = await import("../../packages/catalog/src/index.ts")
  const { hostedAiraFaults } = await import("../../tooling/deploy/hosted-aira.mjs")
  const answer = await stack.post(airaRoutes.usage.path, {}, await stack.signIn())
  const faults = hostedAiraFaults(answer) as string[]
  expect(faults, faults.join(" ")).toEqual([])
})

test("the hosted API believes forwarded headers only from its own front server", async ({ stack, production }) => {
  test.skip(production === undefined, "only the deployed API sits behind a front server with the secret")
  const { airaRoutes, countryHeader, forwardSecretHeader, formatHeaders, visitorAddressHeader } =
    await import("../../packages/catalog/src/index.ts")
  const { forwardedHeaderFaults } = await import("../../tooling/deploy/hosted-aira.mjs")
  const cookie = await stack.signIn()
  const front = await stack.post(airaRoutes.usage.path, {}, cookie)
  const forged = await fetch(`${production?.api ?? ""}${airaRoutes.usage.path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...formatHeaders,
      cookie,
      [forwardSecretHeader]: "forged-not-the-secret",
      [countryHeader]: "US",
      [visitorAddressHeader]: "198.51.100.7",
      "x-forwarded-for": "198.51.100.7",
    },
    body: "{}",
    signal: AbortSignal.timeout(30_000),
  })
  const text = await forged.text()
  const answer = { status: forged.status, json: text.length === 0 ? {} : (JSON.parse(text) as unknown) }
  const faults = forwardedHeaderFaults(front, answer) as string[]
  expect(faults, faults.join(" ")).toEqual([])
})
