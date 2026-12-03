import { readFileSync } from "node:fs"
import { expect, it } from "vitest"

const policy = readFileSync(new URL("../pages/privacy.astro", import.meta.url), "utf8")
const cell = (first: string) => new RegExp(`<td>${first}</td>\\s*<td>([^<]*)</td>`).exec(policy)?.[1] ?? ""

it("lists Sentry as a subprocessor and says what it receives", () => {
  const row = cell("Sentry")
  expect(row).toContain("Error monitoring")
  expect(row).toContain("error messages and stack traces, performance traces, and logs")
  expect(row).toContain("For a sample of editor sessions, and for every session with an error")
  expect(row).toContain("a replay of the page with text and media masked")
  expect(row).toContain("your IP address, your browser and device details")
  expect(row).toContain("If you are signed in, it also receives your email address and your name if you set one.")
  expect(row).toContain("deck content when an error or request carries it")
})

it("tells people in the policy text what Sentry receives", () => {
  expect(policy).toContain("We use Sentry to find and fix errors in the editor and on our server.")
  expect(policy).toContain("records a replay of the page with all text and media masked")
  expect(policy).toContain(
    "If you are signed in, Sentry also receives your email address and your name if you set one, so we can tell who hit an error.",
  )
})

it("scopes the promise to leave out the error message to PostHog", () => {
  expect(policy).toContain("A PostHog crash report never includes the error message")
  expect(policy).not.toContain("A crash report never includes")
})

it("lists Sentry's reports among what keeps the service up", () => {
  expect(cell("Keep the service up, stop abuse, and fix a break")).toContain(
    "error reports, traces, logs, and replays in Sentry",
  )
})
