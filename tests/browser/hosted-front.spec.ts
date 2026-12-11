import { expect } from "@playwright/test"
import { test } from "./api-stack"

test("the hosted API believes forwarded headers only from its own front server", async ({ stack, production }) => {
  if (production === undefined) throw new Error("this spec reads the deployed API behind its front server")
  const { airaRoutes, countryHeader, forwardSecretHeader, formatHeaders, visitorAddressHeader } =
    await import("../../packages/catalog/src/index.ts")
  const { forwardedHeaderFaults } = await import("../../tooling/deploy/hosted-aira.mjs")
  const cookie = await stack.signIn()
  const front = await stack.post(airaRoutes.usage.path, {}, cookie)
  const forged = await fetch(`${production.api}${airaRoutes.usage.path}`, {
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

test("the hosted API believes the site's front server", async ({ production }) => {
  if (production === undefined) throw new Error("this spec reads the deployed API behind the site's front server")
  const { frontRoute } = await import("../../packages/catalog/src/index.ts")
  const { siteFrontFaults } = await import("../../tooling/deploy/hosted-aira.mjs")
  const answer = await fetch(`${production.site}${frontRoute.path}`, {
    method: frontRoute.method,
    signal: AbortSignal.timeout(30_000),
  })
  const text = await answer.text()
  const json = answer.headers.get("content-type")?.includes("json") === true ? (JSON.parse(text) as unknown) : {}
  const faults = siteFrontFaults({ status: answer.status, json }) as string[]
  expect(faults, faults.join(" ")).toEqual([])
})
