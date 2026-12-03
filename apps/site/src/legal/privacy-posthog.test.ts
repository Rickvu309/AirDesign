import { readFileSync } from "node:fs"
import { expect, it } from "vitest"

const policy = readFileSync(new URL("../pages/privacy.astro", import.meta.url), "utf8")

it("tells people PostHog gets crash reports with the error type and code location, never the message", () => {
  const row = /<td>PostHog<\/td>\s*<td>([^<]*)<\/td>/.exec(policy)?.[1]
  expect(row).toContain("crash reports")
  expect(row).toContain(
    "Crash reports carry the error type and where in our code it happened, never the error message.",
  )
  expect(policy).toContain(
    "A PostHog crash report never includes the error message, deck content, or your email address.",
  )
  expect(policy).toContain("Product events and editor crash reports stay in PostHog under the opaque ID")
  expect(policy).toContain("Crash reports from our server carry no ID.")
})

it("tells people PostHog gets the refusal code of a failed tool call", () => {
  const row = /<td>PostHog<\/td>\s*<td>([^<]*)<\/td>/.exec(policy)?.[1]
  expect(row).toContain("agent client and tool names, the refusal code of a failed tool call, and a flag")
})

it("lists crash reports among what keeps the service up", () => {
  const row = /<td>Keep the service up, stop abuse, and fix a break<\/td>\s*<td>([^<]*)<\/td>/.exec(policy)?.[1]
  expect(row).toContain("crash reports")
})
