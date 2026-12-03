import { readFileSync } from "node:fs"
import { expect, it } from "vitest"

const policy = readFileSync(new URL("../pages/privacy.astro", import.meta.url), "utf8")

function rowAfter(firstCell: string): string | undefined {
  return new RegExp(`<td>${firstCell}</td>\\s*<td>([^<]*)</td>`).exec(policy)?.[1]
}

it("lists Intercom as the customer messaging subprocessor and what it receives", () => {
  const row = rowAfter("Intercom")
  expect(row).toContain("Customer messaging.")
  expect(row).toContain("the messages you send us and our replies")
  expect(row).toContain("for people who are signed in, the opaque ID, email address, and name")
  expect(row).toContain("the page address, browser and device details, and IP address")
  expect(row).toContain("Intercom sets cookies in the app.")
  expect(policy).not.toContain("on the site")
})

it("names Intercom where the page says who gets the opaque ID", () => {
  expect(policy).toContain("and to Intercom so we know who sent a message")
})

it("keeps the no-cookie promise to PostHog page views and states Intercom's cookies", () => {
  expect(policy).toContain("PostHog sets no cookies and records no sessions for these page views.")
  expect(policy).not.toContain("PostHog uses no cookies")
  expect(policy).toContain(
    "Intercom sets cookies in the app to remember your conversation and your device. When you sign out, we clear them.",
  )
})

it("gives a purpose and legal basis for answering messages", () => {
  const row = /<td>Answer your messages<\/td>\s*<td>([^<]*)<\/td>\s*<td>([^<]*)<\/td>/.exec(policy)
  expect(row?.[1]).toContain("Messenger conversations")
  expect(row?.[2]).toBe("Legitimate interest in supporting the people who use the service")
})

it("says how long Intercom keeps a conversation", () => {
  expect(policy).toContain("Conversations stay in Intercom until we delete them.")
})
