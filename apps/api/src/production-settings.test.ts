import { allowance } from "@airdesign/usage"
import { describe, expect, it } from "vitest"

import { airaModel } from "./aira/aira.js"
import { settings } from "./platform/settings-table.js"
import { readSentrySettings, readStartSettings } from "./platform/start-settings.js"

const production: Readonly<Record<string, string>> = {
  SESSION_DATABASE_URL: "postgresql://session:a@postgres.railway.internal:5432/railway",
  DECK_DATABASE_URL: "postgresql://deck:a@postgres.railway.internal:5432/railway",
  LISTEN_DATABASE_URL: "postgresql://listen:a@postgres.railway.internal:5432/railway",
  MIGRATOR_DATABASE_URL: "postgresql://migrator:a@postgres.railway.internal:5432/railway",
  PORT: "8080",
  PUBLIC_ORIGIN: "https://studio.airdesign.app",
  SITE_ORIGIN: "https://airdesign.app",
  MCP_RESOURCE: "https://studio.airdesign.app/mcp",
  API_HOSTS: "studio.airdesign.app,api-production-f919c062.up.railway.app",
  COOKIE_DOMAIN: "airdesign.app",
  FORWARD_SECRET: "forward-secret-not-real",
  RESEND_API_KEY: "re_not_real",
  RESEND_FROM: "AirDesign <sign-in@airdesign.app>",
  R2_ACCOUNT_ID: "account",
  R2_ACCESS_KEY_ID: "access",
  R2_SECRET_ACCESS_KEY: "secret",
  R2_BUCKET: "bucket",
  AIRA_ANTHROPIC_KEY: "test-key-not-real",
  AIRA_USER_SECRET: "test-user-secret-not-real-0123456789abcdef",
  POSTHOG_KEY: "phc_not_real",
  INTERNAL_EMAILS: "team@example.com",
  SENTRY_DSN: "https://k@o1.ingest.sentry.io/2",
  RAILWAY_ENVIRONMENT_NAME: "production",
  RAILWAY_GIT_COMMIT_SHA: "4acc95d3ec",
  LINEAR_API_KEY: "lin_api_not_real",
  LINEAR_TEAM_ID: "team",
  LINEAR_TRIAGE_STATE_ID: "state",
  LINEAR_FEEDBACK_LABEL_ID: "feedback",
  LINEAR_AGENT_LABEL_ID: "agent",
  LOGO_DEV_SECRET_KEY: "sk_not_real",
  PEXELS_API_KEY: "pexels-not-real",
  INTERCOM_MESSENGER_SECRET: "messenger-not-real",
  SMOKE_TOKEN: "smoke-not-real",
}

const unsetOnProduction = [
  "ADMIN_DATABASE_URL",
  "SMTP_URL",
  "SMTP_FROM",
  "INVITE_MAILS_PER_ADDRESS",
  "INVITE_MAILS_PER_DAY",
  "FILES_FOLDER",
  "FONT_LIBRARY",
  "HISTORY_TRIM",
  "EARLY_ACCOUNTS",
  "AIRA_MODEL",
  "AIRA_DRAWING_MODEL",
  "ANTHROPIC_BASE_URL",
  "AIRA_WEEKLY_ALLOWANCE",
  "AIRA_WEEKLY_CEILING",
  "AIRA_COUNTRY_CHECK",
  "LOGO_LOOKUPS_PER_HOUR",
  "ACCOUNT_DECKS",
  "ACCOUNT_STORAGE_GB",
  "AIRA",
  "POSTHOG_HOST",
  "NODE_ENV",
  "AIRDESIGN_COMPARE_FONT_LAYOUT",
  "ADMIN_EMAILS",
  "SENTRY_READ_TOKEN",
  "SENTRY_ORG",
  "SENTRY_PROJECTS",
  "POSTHOG_READ_KEY",
  "POSTHOG_PROJECT_ID",
  "GITHUB_REPO",
  "GITHUB_READ_TOKEN",
  "INTERCOM_ACCESS_TOKEN",
  "PHOTO_URL",
  "PHOTO_SECRET",
]

describe("production's variables as they are today", () => {
  it("names every setting in the table as set on production or as left unset there", () => {
    const named = new Set([...Object.keys(production), ...unsetOnProduction])
    expect(settings.map(({ name }) => name).filter((name) => !named.has(name))).toEqual([])
  })

  it("reads them as main did, with the hosted Aira allowance and country check", () => {
    const read = readStartSettings(production)
    expect(read).toMatchObject({
      port: 8080,
      listenHost: "0.0.0.0",
      showSignInLink: false,
      publicOrigin: "https://studio.airdesign.app",
      siteOrigin: "https://airdesign.app",
      resource: "https://studio.airdesign.app/mcp",
      hosts: ["studio.airdesign.app", "api-production-f919c062.up.railway.app"],
      cookieDomain: "airdesign.app",
      mail: { kind: "resend", key: "re_not_real", from: "AirDesign <sign-in@airdesign.app>" },
      r2: { accountId: "account", accessKeyId: "access", secretAccessKey: "secret", bucket: "bucket" },
      fontLibrary: true,
      trimHistory: true,
      forwardSecret: "forward-secret-not-real",
      believeNoFront: false,
      logoDevKey: "sk_not_real",
      pexelsKey: "pexels-not-real",
      compareFontLayout: false,
      commit: "4acc95d3ec",
      smokeToken: "smoke-not-real",
      linear: { key: "lin_api_not_real" },
      aira: { on: true, model: undefined, limits: { allowance, countries: true, ceiling: 200_000_000_000 } },
      accountLimits: { logoLookups: 120, decks: 5_000, stored: 20_000_000_000 },
      signals: { key: "phc_not_real", host: undefined, internalEmails: "team@example.com" },
      intercom: { messengerSecret: "messenger-not-real" },
    })
    expect(allowance).toBe(4_000_000_000)
    expect(settings.find(({ name }) => name === "AIRA_MODEL")).toMatchObject({ fallback: airaModel })
    expect(readSentrySettings(production)).toEqual({
      dsn: "https://k@o1.ingest.sentry.io/2",
      environment: "production",
      commit: "4acc95d3ec",
    })
  })

  it("keeps the hosted Aira limits whichever optional production variable is missing", () => {
    for (const name of ["API_HOSTS", "COOKIE_DOMAIN", "INTERNAL_EMAILS", "SMOKE_TOKEN"]) {
      const read = readStartSettings({ ...production, [name]: undefined })
      expect(read).toMatchObject({ aira: { limits: { allowance, countries: true } }, mail: { kind: "resend" } })
    }
  })

  it("starts without FORWARD_SECRET, keeping the hosted limits but believing no front server", () => {
    for (const name of ["FORWARD_SECRET", "API_HOSTS", "COOKIE_DOMAIN", "INTERNAL_EMAILS", "SMOKE_TOKEN"]) {
      const read = readStartSettings({ ...production, [name]: undefined })
      expect(read).toMatchObject({ aira: { limits: { allowance, countries: true } }, mail: { kind: "resend" } })
      expect(read).toMatchObject({ believeNoFront: name === "FORWARD_SECRET" })
    }
  })
})
