import { describe, expect, it } from "vitest"

import { selfHostRefusal } from "./self-host-environment.js"
import { posthogQueryHost, readStartSettings } from "./start-settings.js"

const good = {
  SESSION_DATABASE_URL: "postgres://session:secret-one@127.0.0.1:5432/api",
  DECK_DATABASE_URL: "postgres://deck:secret-two@127.0.0.1:5432/api",
  LISTEN_DATABASE_URL: "postgres://listen:secret-three@127.0.0.1:5432/api",
  PUBLIC_ORIGIN: "https://app.example",
  SITE_ORIGIN: "https://site.example",
  MCP_RESOURCE: "https://mcp.example/mcp",
  RESEND_API_KEY: "resend-secret",
  RESEND_FROM: "sign-in@app.example",
}

function read(values: Record<string, string | undefined>) {
  return readStartSettings({ ...good, ...values })
}

function sentence(values: Record<string, string | undefined>): string | undefined {
  const outcome = read(values)
  return "refusal" in outcome ? outcome.refusal : undefined
}

describe("admin settings", () => {
  it("opens no admin area when ADMIN_EMAILS is unset, empty or only commas", () => {
    for (const emails of [undefined, "", " , ,"])
      expect(read({ ADMIN_EMAILS: emails })).toMatchObject({ admin: undefined })
  })

  it("lowercases and trims the admin addresses", () => {
    expect(read({ ADMIN_EMAILS: " Ana@Example.com ,bo@example.com," })).toMatchObject({
      admin: { emails: ["ana@example.com", "bo@example.com"], sentry: undefined, posthog: undefined },
    })
  })

  it("refuses a partial Sentry set with the missing name and what is set", () => {
    expect(sentence({ SENTRY_READ_TOKEN: "t", SENTRY_ORG: "org" })).toBe(
      "SENTRY_PROJECTS is missing while SENTRY_READ_TOKEN and SENTRY_ORG is set: set it to Sentry project slugs separated by commas, such as api,web.",
    )
    expect(sentence({ SENTRY_PROJECTS: "api" })?.startsWith("SENTRY_READ_TOKEN is missing while SENTRY_PROJECTS")).toBe(
      true,
    )
  })

  it("refuses a partial PostHog read set", () => {
    expect(
      sentence({ POSTHOG_READ_KEY: "phx" })?.startsWith("POSTHOG_PROJECT_ID is missing while POSTHOG_READ_KEY"),
    ).toBe(true)
    expect(sentence({ POSTHOG_PROJECT_ID: "12" })?.startsWith("POSTHOG_READ_KEY is missing")).toBe(true)
    expect(
      sentence({ POSTHOG_READ_KEY: "phx", POSTHOG_PROJECT_ID: "abc" })?.startsWith("POSTHOG_PROJECT_ID is not"),
    ).toBe(true)
  })

  it("refuses a GitHub token without a repository and a repository not shaped owner/name", () => {
    expect(sentence({ GITHUB_READ_TOKEN: "t" })?.startsWith("GITHUB_REPO is missing")).toBe(true)
    expect(sentence({ GITHUB_REPO: "just-a-name" })?.startsWith("GITHUB_REPO is not owner/name")).toBe(true)
  })

  it("reads every source when all are set", () => {
    expect(
      read({
        ADMIN_EMAILS: "ana@example.com",
        SENTRY_READ_TOKEN: "sentry-not-real",
        SENTRY_ORG: "org",
        SENTRY_PROJECTS: "api, web",
        POSTHOG_READ_KEY: "phx-not-real",
        POSTHOG_PROJECT_ID: "42",
        POSTHOG_HOST: "https://eu.i.posthog.com",
        GITHUB_REPO: "owner/repo",
        INTERCOM_ACCESS_TOKEN: "intercom-not-real",
      }),
    ).toMatchObject({
      admin: {
        sentry: { token: "sentry-not-real", org: "org", projects: ["api", "web"] },
        posthog: { key: "phx-not-real", project: "42", host: "https://eu.posthog.com" },
        github: { repo: "owner/repo", token: undefined },
        intercom: { token: "intercom-not-real" },
      },
    })
  })

  it("asks PostHog's app host, not its capture host", () => {
    expect(posthogQueryHost(undefined)).toBe("https://us.posthog.com")
    expect(posthogQueryHost("https://us.i.posthog.com")).toBe("https://us.posthog.com")
    expect(posthogQueryHost("https://eu.i.posthog.com/")).toBe("https://eu.posthog.com")
    expect(posthogQueryHost("https://posthog.example.com")).toBe("https://posthog.example.com")
  })

  it("names a stray ADMIN_ setting on a server of your own", () => {
    expect(selfHostRefusal({ ADMIN_EMAIL: "ana@example.com" })?.refusal).toBe(
      "ADMIN_EMAIL is not a setting AirDesign reads: rename it to ADMIN_EMAILS, or remove it.",
    )
    expect(selfHostRefusal({ GITHUB_TOKEN: "t", GITHUB_SHA: "abc", SENTRY_AUTH_TOKEN: "t" })).not.toMatchObject({
      refusal: expect.stringContaining("is not a setting"),
    })
  })
})
