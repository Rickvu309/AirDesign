import { describe, expect, it } from "vitest"

import { runSetup } from "./provision.js"
import { readSentrySettings, readStartSettings } from "./start-settings.js"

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

function sentence(values: Record<string, string | undefined>): string | undefined {
  const outcome = readStartSettings({ ...good, ...values })
  return "refusal" in outcome ? outcome.refusal : undefined
}

describe("readStartSettings for a self-host", () => {
  const databases = {
    SESSION_DATABASE_URL: good.SESSION_DATABASE_URL,
    DECK_DATABASE_URL: good.DECK_DATABASE_URL,
    LISTEN_DATABASE_URL: good.LISTEN_DATABASE_URL,
  }

  it("starts on localhost with only the database settings, with every service of ours off", () => {
    expect(readStartSettings({ ...databases, AIRA_WEEKLY_ALLOWANCE: "off", AIRA_COUNTRY_CHECK: "off" })).toMatchObject({
      port: 3000,
      listenHost: "127.0.0.1",
      showSignInLink: true,
      publicOrigin: "http://localhost:3000",
      siteOrigin: "http://localhost:3000",
      resource: "http://localhost:3000/mcp",
      hosts: ["localhost", "127.0.0.1", "[::1]"],
      mail: { kind: "log" },
      r2: undefined,
      filesFolder: "data/files",
      fontLibrary: true,
      aira: { on: false, limits: { allowance: Number.POSITIVE_INFINITY, countries: false } },
      signals: { key: undefined, host: undefined },
      linear: undefined,
      logoDevKey: undefined,
      pexelsKey: undefined,
      intercom: undefined,
    })
  })

  it("keeps the hosted Aira allowance and country check until the operator turns them off", () => {
    expect(readStartSettings(databases)).toMatchObject({
      aira: { limits: { allowance: 4_000_000_000, countries: true } },
    })
  })

  it("builds the default addresses from the port", () => {
    expect(readStartSettings({ ...databases, PORT: "8080" })).toMatchObject({
      publicOrigin: "http://localhost:8080",
      resource: "http://localhost:8080/mcp",
    })
  })

  it("allows http only on a local host", () => {
    for (const origin of ["http://localhost:8080", "http://127.0.0.1:3000", "http://[::1]:3000", "http://localhost"])
      expect(readStartSettings({ ...databases, PUBLIC_ORIGIN: origin })).toMatchObject({ publicOrigin: origin })
    expect(sentence({ PUBLIC_ORIGIN: "http://decks.example.com" })).toBe(
      "PUBLIC_ORIGIN uses http:// on a host other than localhost: set it to the address people open, starting with https:// (http:// only on localhost), such as https://decks.example.com.",
    )
    expect(sentence({ PUBLIC_ORIGIN: "http://localhost.example.com" })).toContain("uses http://")
  })

  it("sends mail by SMTP when SMTP_URL and SMTP_FROM are set", () => {
    expect(
      readStartSettings({ ...databases, SMTP_URL: "smtps://user:pass@mail.example:465", SMTP_FROM: "a@example.com" }),
    ).toMatchObject({ mail: { kind: "smtp", url: "smtps://user:pass@mail.example:465", from: "a@example.com" } })
    const smtp = (url: string) => readStartSettings({ ...databases, SMTP_URL: url, SMTP_FROM: "a@example.com" })
    expect(smtp("https://mail.example")).toEqual({
      refusal:
        "SMTP_URL is not an SMTP address: set it to an smtp:// or smtps:// address, such as smtps://user:password@mail.example.com:465.",
    })
    expect(sentence({ SMTP_URL: "smtp://mail.example", SMTP_FROM: "a@example.com" })).toBe(
      "RESEND_API_KEY is set beside SMTP_URL: keep the settings of only the mail service you use.",
    )
  })

  it("answers every refusal in one sentence that names the setting and what to put there", () => {
    const outcomes = [
      sentence({ SESSION_DATABASE_URL: undefined }),
      sentence({ PORT: "x" }),
      sentence({ PUBLIC_ORIGIN: "decks" }),
      sentence({ SITE_ORIGIN: "https://site.example/path" }),
      sentence({ MCP_RESOURCE: "ftp://mcp.example" }),
      sentence({ COOKIE_DOMAIN: "a b" }),
      sentence({ R2_BUCKET: "files" }),
      sentence({ AIRA_ANTHROPIC_KEY: "test-key-not-real" }),
      sentence({ AIRA_ANTHROPIC_KEY: "test-key-not-real", AIRA_USER_SECRET: "short" }),
      sentence({ AIRA_WEEKLY_ALLOWANCE: "four" }),
      sentence({ AIRA_COUNTRY_CHECK: "yes" }),
      sentence({ AIRA_MODEL: "claude sonnet" }),
      sentence({ AIRA_DRAWING_MODEL: "claude opus" }),
      sentence({ FONT_LIBRARY: "maybe" }),
      sentence({ RESEND_API_KEY: undefined, RESEND_FROM: undefined }),
    ]
    for (const outcome of outcomes) {
      expect(outcome).toMatch(/^[A-Z0-9_]+ [^:\n]+: set it to [^\n]+, such as [^\n]+\.$/)
      expect(outcome?.match(/\. [A-Z]/)).toBeNull()
    }
  })
})

describe("readStartSettings for Aira's model and limits", () => {
  it("reads the model, the weekly allowance in dollars and the country check", () => {
    expect(
      readStartSettings({
        ...good,
        AIRA_MODEL: "claude-opus-5-5",
        AIRA_WEEKLY_ALLOWANCE: "4",
        AIRA_COUNTRY_CHECK: "on",
      }),
    ).toMatchObject({ aira: { model: "claude-opus-5-5", limits: { allowance: 4_000_000_000, countries: true } } })
    expect(readStartSettings({ ...good, AIRA_WEEKLY_ALLOWANCE: "12.5" })).toMatchObject({
      aira: { limits: { allowance: 12_500_000_000 } },
    })
    expect(readStartSettings({ ...good, AIRA_WEEKLY_ALLOWANCE: "0" })).toMatchObject({
      aira: { limits: { allowance: 0 } },
    })
    expect(readStartSettings({ ...good, AIRA_WEEKLY_ALLOWANCE: "off", AIRA_COUNTRY_CHECK: "off" })).toMatchObject({
      aira: { limits: { allowance: Number.POSITIVE_INFINITY, countries: false } },
    })
  })

  it("draws with the stronger model unless another is named or it is off", () => {
    expect(readStartSettings(good)).toMatchObject({ aira: { drawing: "claude-opus-5-6" } })
    expect(readStartSettings({ ...good, AIRA_DRAWING_MODEL: "claude-opus-5-5" })).toMatchObject({
      aira: { drawing: "claude-opus-5-5" },
    })
    expect(readStartSettings({ ...good, AIRA_DRAWING_MODEL: "off" })).toMatchObject({ aira: { drawing: undefined } })
  })

  it("turns the font library off only when asked", () => {
    expect(readStartSettings({ ...good, FONT_LIBRARY: "off" })).toMatchObject({ fontLibrary: false })
    expect(readStartSettings({ ...good, FONT_LIBRARY: "on" })).toMatchObject({ fontLibrary: true })
    expect(sentence({ FONT_LIBRARY: "no" })).toBe(
      "FONT_LIBRARY is neither on nor off: set it to on or off, such as off.",
    )
  })
})

describe("readSentrySettings", () => {
  it("reads the DSN, the environment and the commit, and leaves Sentry off without a DSN", () => {
    expect(readSentrySettings({})).toEqual({ dsn: undefined, environment: "development", commit: undefined })
    expect(readSentrySettings({ SENTRY_DSN: "", RAILWAY_ENVIRONMENT_NAME: "production" })).toMatchObject({
      dsn: undefined,
      environment: "production",
    })
    expect(
      readSentrySettings({ SENTRY_DSN: "https://k@o1.ingest.sentry.io/2", RAILWAY_GIT_COMMIT_SHA: "abc123" }),
    ).toEqual({ dsn: "https://k@o1.ingest.sentry.io/2", environment: "development", commit: "abc123" })
  })
})

describe("where a self-host listens", () => {
  const databases = {
    SESSION_DATABASE_URL: good.SESSION_DATABASE_URL,
    DECK_DATABASE_URL: good.DECK_DATABASE_URL,
    LISTEN_DATABASE_URL: good.LISTEN_DATABASE_URL,
  }

  it("listens on loopback only while it hands sign-in links to the page", () => {
    expect(readStartSettings(databases)).toMatchObject({ showSignInLink: true, listenHost: "127.0.0.1" })
    const smtp = { SMTP_URL: "smtp://mail.example", SMTP_FROM: "a@example.com" }
    expect(readStartSettings({ ...databases, ...smtp })).toMatchObject({ showSignInLink: false, listenHost: "0.0.0.0" })
    expect(readStartSettings({ ...databases, PUBLIC_ORIGIN: "https://decks.example.com" })).toEqual({
      refusal:
        "SMTP_URL is missing while PUBLIC_ORIGIN is not on localhost: set it to an smtp:// or smtps:// address, such as smtps://user:password@mail.example.com:465.",
    })
  })

  it("refuses log mail while any address it answers for is not on localhost", () => {
    const fix = "set it to an smtp:// or smtps:// address, such as smtps://user:password@mail.example.com:465."
    expect(readStartSettings({ ...databases, SITE_ORIGIN: "https://site.example.com" })).toEqual({
      refusal: `SMTP_URL is missing while SITE_ORIGIN is not on localhost: ${fix}`,
    })
    expect(readStartSettings({ ...databases, MCP_RESOURCE: "https://mcp.example.com/mcp" })).toEqual({
      refusal: `SMTP_URL is missing while MCP_RESOURCE is not on localhost: ${fix}`,
    })
    expect(readStartSettings({ ...databases, API_HOSTS: "localhost,decks.example.com" })).toEqual({
      refusal: `SMTP_URL is missing while API_HOSTS is not on localhost: ${fix}`,
    })
    expect(readStartSettings({ ...databases, API_HOSTS: "localhost,127.0.0.1" })).toMatchObject({
      showSignInLink: true,
      hosts: ["localhost", "127.0.0.1"],
    })
  })
})

it("stops setup with one sentence when the migrator url is missing", async () => {
  const lines: string[] = []
  expect(await runSetup({}, (_, line) => lines.push(line))).toBe(1)
  expect(lines).toEqual([
    "MIGRATOR_DATABASE_URL is missing: set it to a Postgres address with the migrator role and its password, such as postgres://migrator:password@localhost:5432/airdesign.",
  ])
})
