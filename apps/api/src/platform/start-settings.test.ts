import { describe, expect, it } from "vitest"

import { readStartSettings } from "./start-settings.js"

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

function refused(values: Record<string, string | undefined>): string | undefined {
  const outcome = readStartSettings({ ...good, ...values })
  return "refusal" in outcome ? outcome.refusal.split(" ")[0] : undefined
}

function sentence(values: Record<string, string | undefined>): string | undefined {
  const outcome = readStartSettings({ ...good, ...values })
  return "refusal" in outcome ? outcome.refusal : undefined
}

const notOrigins = [
  "http://app.example",
  "https://app.example/path",
  "https://app.example/",
  "app",
  "https://user:secret@app.example",
  "https://app.example:443",
  "https://app.example?x=1",
  "https://app.example#x",
  "HTTPS://APP.EXAMPLE",
  "https://app.example\u0000",
  "https://[",
]

describe("readStartSettings", () => {
  it("starts without storage when every R2 setting is absent or empty", () => {
    expect(readStartSettings(good)).toMatchObject({ r2: undefined })
    expect(
      readStartSettings({ ...good, R2_ACCOUNT_ID: "", R2_ACCESS_KEY_ID: "", R2_SECRET_ACCESS_KEY: "", R2_BUCKET: "" }),
    ).toMatchObject({ r2: undefined })
  })

  it("reads the photo service only with both its address and its secret", () => {
    const photo = { PHOTO_URL: "http://photo.internal:3100", PHOTO_SECRET: "example" }
    expect(readStartSettings(good)).toMatchObject({ photo: undefined })
    expect(readStartSettings({ ...good, ...photo })).toMatchObject({
      photo: { url: "http://photo.internal:3100", secret: "example" },
    })
    expect(refused({ ...photo, PHOTO_SECRET: undefined })).toBe("PHOTO_SECRET")
    expect(refused({ ...photo, PHOTO_URL: undefined })).toBe("PHOTO_URL")
    expect(sentence({ ...photo, PHOTO_URL: "photo.internal" })).toContain("PHOTO_URL is not an http or https address")
  })

  it("reads all four R2 settings together", () => {
    expect(
      readStartSettings({
        ...good,
        R2_ACCOUNT_ID: "example",
        R2_ACCESS_KEY_ID: "example",
        R2_SECRET_ACCESS_KEY: "example",
        R2_BUCKET: "originals",
      }),
    ).toMatchObject({
      r2: { accountId: "example", accessKeyId: "example", secretAccessKey: "example", bucket: "originals" },
    })
  })

  it("names the first missing R2 setting for every partial configuration", () => {
    const names = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"]
    for (let mask = 1; mask < 15; mask++) {
      const values = Object.fromEntries(names.map((name, index) => [name, mask & (1 << index) ? "example" : ""]))
      expect(refused(values)).toBe(names.find((_, index) => !(mask & (1 << index))))
    }
  })

  it("enables Linear delivery only with the key, team, triage state and both labels", () => {
    const env = {
      LINEAR_API_KEY: "key",
      LINEAR_TEAM_ID: "team",
      LINEAR_TRIAGE_STATE_ID: "triage",
      LINEAR_FEEDBACK_LABEL_ID: "feedback",
      LINEAR_AGENT_LABEL_ID: "agent",
    }
    expect(readStartSettings({ ...good, ...env })).toMatchObject({
      linear: { key: "key", teamId: "team", stateId: "triage", feedback: "feedback", agent: "agent" },
    })
    for (const name of Object.keys(env))
      expect(readStartSettings({ ...good, ...env, [name]: "" })).toMatchObject({ linear: undefined })
  })

  it("returns every setting the entry needs", () => {
    expect(
      readStartSettings({ ...good, PORT: "8080", COOKIE_DOMAIN: "link.example", API_HOSTS: " A.example, ,b.example " }),
    ).toEqual({
      sessionUrl: good.SESSION_DATABASE_URL,
      deckUrl: good.DECK_DATABASE_URL,
      listenUrl: good.LISTEN_DATABASE_URL,
      port: 8080,
      listenHost: "0.0.0.0",
      showSignInLink: false,
      publicOrigin: good.PUBLIC_ORIGIN,
      siteOrigin: good.SITE_ORIGIN,
      resource: good.MCP_RESOURCE,
      cookieDomain: "link.example",
      hosts: ["a.example", "b.example"],
      commit: undefined,
      smokeToken: undefined,
      linear: undefined,
      mail: { kind: "resend", key: good.RESEND_API_KEY, from: good.RESEND_FROM },
      r2: undefined,
      filesFolder: "data/files",
      fontLibrary: true,
      trimHistory: true,
      forwardSecret: undefined,
      inviteMails: { perAddress: 10, perDay: 2000 },
      believeNoFront: false,
      aira: {
        on: false,
        key: undefined,
        secret: undefined,
        model: undefined,
        drawing: "claude-opus-5-6",
        limits: { allowance: 4_000_000_000, countries: true, ceiling: 200_000_000_000 },
      },
      accountLimits: { logoLookups: 120, decks: 5_000, stored: 20_000_000_000 },
      compareFontLayout: false,
      signals: { key: undefined, host: undefined, internalEmails: undefined },
      intercom: undefined,
      earlyAccounts: [],
    })
  })

  it("reads each account limit as a whole number, or off for none, and refuses anything else", () => {
    expect(
      readStartSettings({ ...good, LOGO_LOOKUPS_PER_HOUR: "off", ACCOUNT_DECKS: "40", ACCOUNT_STORAGE_GB: "2" }),
    ).toMatchObject({ accountLimits: { logoLookups: Number.POSITIVE_INFINITY, decks: 40, stored: 2_000_000_000 } })
    expect(readStartSettings({ ...good, AIRA_WEEKLY_CEILING: "off" })).toMatchObject({
      aira: { limits: { ceiling: Number.POSITIVE_INFINITY } },
    })
    expect(readStartSettings({ ...good, ACCOUNT_DECKS: "many" })).toMatchObject({
      refusal: expect.stringContaining("ACCOUNT_DECKS is not a whole number"),
    })
  })

  it("signs Intercom tokens only with both the Messenger secret and the account id secret", () => {
    const userSecret = "u".repeat(32)
    expect(
      readStartSettings({ ...good, INTERCOM_MESSENGER_SECRET: "messenger", AIRA_USER_SECRET: userSecret }),
    ).toMatchObject({ intercom: { messengerSecret: "messenger", userSecret } })
    expect(readStartSettings({ ...good, INTERCOM_MESSENGER_SECRET: "messenger" })).toMatchObject({
      intercom: undefined,
    })
    expect(readStartSettings({ ...good, INTERCOM_MESSENGER_SECRET: "", AIRA_USER_SECRET: userSecret })).toMatchObject({
      intercom: undefined,
    })
  })

  it("needs the account id secret beside a PostHog key", () => {
    expect(sentence({ POSTHOG_KEY: "phc_example" })).toBe(
      "AIRA_USER_SECRET is missing or shorter than 32 characters while POSTHOG_KEY is set: set it to 32 or more random characters, such as the output of openssl rand -hex 32.",
    )
  })

  it("reads the PostHog settings from the environment", () => {
    expect(
      readStartSettings({
        ...good,
        AIRA_USER_SECRET: "s".repeat(32),
        POSTHOG_KEY: "phc_example",
        POSTHOG_HOST: "https://capture.example",
        INTERNAL_EMAILS: "owner@example.com",
      }),
    ).toMatchObject({
      signals: { key: "phc_example", host: "https://capture.example", internalEmails: "owner@example.com" },
    })
  })

  it("reads the early accounts, and has none when the setting is missing or holds no address", () => {
    const early = (EARLY_ACCOUNTS: string | undefined) => readStartSettings({ ...good, EARLY_ACCOUNTS })
    expect(early(" Ada@Example.com, ,linh@example.com")).toMatchObject({
      earlyAccounts: ["ada@example.com", "linh@example.com"],
    })
    for (const none of [undefined, "", " , ,"]) expect(early(none)).toMatchObject({ earlyAccounts: [] })
  })

  it("compares font layout only in development with the flag set", () => {
    const compare = (NODE_ENV: string | undefined, flag: string | undefined) =>
      readStartSettings({ ...good, NODE_ENV, AIRDESIGN_COMPARE_FONT_LAYOUT: flag })
    expect(compare("development", "1")).toMatchObject({ compareFontLayout: true })
    expect(compare("production", "1")).toMatchObject({ compareFontLayout: false })
    expect(compare(undefined, "1")).toMatchObject({ compareFontLayout: false })
    expect(compare("development", "0")).toMatchObject({ compareFontLayout: false })
    expect(compare("development", undefined)).toMatchObject({ compareFontLayout: false })
  })

  it("reads the commit and the smoke token", () => {
    expect(readStartSettings({ ...good, RAILWAY_GIT_COMMIT_SHA: "abc123", SMOKE_TOKEN: "smoke-secret" })).toMatchObject(
      {
        commit: "abc123",
        smokeToken: "smoke-secret",
      },
    )
  })

  it("leaves the commit and the smoke token absent when empty or unset", () => {
    expect(readStartSettings(good)).toMatchObject({ commit: undefined, smokeToken: undefined })
    expect(readStartSettings({ ...good, RAILWAY_GIT_COMMIT_SHA: "", SMOKE_TOKEN: "" })).toMatchObject({
      commit: undefined,
      smokeToken: undefined,
    })
  })

  it("caps invite mail at the hosted counts unless a whole number is set, and refuses anything else", () => {
    expect(readStartSettings(good)).toMatchObject({ inviteMails: { perAddress: 10, perDay: 2000 } })
    expect(readStartSettings({ ...good, INVITE_MAILS_PER_ADDRESS: "3", INVITE_MAILS_PER_DAY: "50" })).toMatchObject({
      inviteMails: { perAddress: 3, perDay: 50 },
    })
    for (const bad of ["0", "-1", "2.5", "off", "10 "])
      expect([refused({ INVITE_MAILS_PER_ADDRESS: bad }), refused({ INVITE_MAILS_PER_DAY: bad })]).toEqual([
        "INVITE_MAILS_PER_ADDRESS",
        "INVITE_MAILS_PER_DAY",
      ])
  })

  it("does not refuse to start for a missing commit or smoke token", () => {
    expect(refused({ RAILWAY_GIT_COMMIT_SHA: undefined, SMOKE_TOKEN: undefined })).toBeUndefined()
  })

  it("reads the forward secret when set and leaves it absent when empty or unset", () => {
    expect(readStartSettings({ ...good, FORWARD_SECRET: "shared-secret" })).toMatchObject({
      forwardSecret: "shared-secret",
    })
    expect(readStartSettings({ ...good, FORWARD_SECRET: "" })).toMatchObject({ forwardSecret: undefined })
    expect(readStartSettings(good)).toMatchObject({ forwardSecret: undefined })
  })

  it("defaults the port, the cookie domain and the hosts", () => {
    const hosts = ["app.example", "mcp.example", "localhost", "127.0.0.1", "[::1]"]
    expect(readStartSettings(good)).toMatchObject({ port: 3000, cookieDomain: undefined, hosts })
    expect(readStartSettings({ ...good, PORT: "", COOKIE_DOMAIN: "", API_HOSTS: " , " })).toMatchObject({
      port: 3000,
      cookieDomain: undefined,
      hosts,
    })
  })

  it("accepts the edges of the port range", () => {
    expect(readStartSettings({ ...good, PORT: "1" })).toMatchObject({ port: 1 })
    expect(readStartSettings({ ...good, PORT: "65535" })).toMatchObject({ port: 65535 })
  })

  describe("exits when a database url is missing", () => {
    for (const name of ["SESSION_DATABASE_URL", "DECK_DATABASE_URL", "LISTEN_DATABASE_URL"]) {
      it(name, () => {
        expect(refused({ [name]: undefined })).toBe(name)
      })
    }

    it("names the first missing url in one sentence that says what to put there", () => {
      expect(sentence({ SESSION_DATABASE_URL: undefined, LISTEN_DATABASE_URL: undefined })).toBe(
        "SESSION_DATABASE_URL is missing: set it to a Postgres address with the session role and its password, such as postgres://session:password@localhost:5432/airdesign.",
      )
    })

    it("refuses a database url that is not a Postgres address", () => {
      expect(sentence({ DECK_DATABASE_URL: "mysql://deck@localhost/api" })).toBe(
        "DECK_DATABASE_URL is not a Postgres address: set it to a Postgres address with the deck role and its password, such as postgres://deck:password@localhost:5432/airdesign.",
      )
    })

    it("puts no url into the refusal", () => {
      const outcome = readStartSettings({ ...good, DECK_DATABASE_URL: undefined })
      expect(JSON.stringify(outcome)).not.toContain("secret")
    })
  })

  describe("exits when a database url is empty", () => {
    for (const name of ["SESSION_DATABASE_URL", "DECK_DATABASE_URL", "LISTEN_DATABASE_URL"]) {
      it(name, () => {
        expect(refused({ [name]: "" })).toBe(name)
      })
    }
  })

  describe("exits when the port is not a port", () => {
    for (const port of [
      "0",
      "abc",
      "70000",
      "1e4",
      "0x1F90",
      " 8080",
      "8080 ",
      "-1",
      "1.5",
      "65536",
      "\u0663\u0660\u0660\u0660",
      "99999999999999999999",
      "8080\u0000",
    ]) {
      it(JSON.stringify(port), () => {
        expect(refused({ PORT: port })).toBe("PORT")
      })
    }
  })

  describe("exits when the public origin is not an origin", () => {
    for (const value of notOrigins) {
      it(JSON.stringify(value), () => {
        expect(refused({ PUBLIC_ORIGIN: value })).toBe("PUBLIC_ORIGIN")
      })
    }
  })

  describe("exits when the site origin is not an origin", () => {
    for (const value of notOrigins) {
      it(JSON.stringify(value), () => {
        expect(refused({ SITE_ORIGIN: value })).toBe("SITE_ORIGIN")
      })
    }
  })

  describe("exits when the MCP address is not an https url", () => {
    for (const value of ["http://mcp.example/mcp", "not a url", "ftp://mcp.example/mcp", "https:", "https://["]) {
      it(JSON.stringify(value), () => {
        expect(refused({ MCP_RESOURCE: value })).toBe("MCP_RESOURCE")
      })
    }
  })

  describe("exits when the cookie domain is not a host name", () => {
    for (const value of [
      "app.example; SameSite=None",
      "https://app.example",
      "app example",
      "app\u0000.example",
      "app_example",
      "app.example\r\nSet-Cookie: a=b",
    ]) {
      it(JSON.stringify(value), () => {
        expect(refused({ COOKIE_DOMAIN: value })).toBe("COOKIE_DOMAIN")
      })
    }
  })

  describe("exits when one of a mail service's two settings is missing or empty", () => {
    for (const name of ["RESEND_API_KEY", "RESEND_FROM"]) {
      for (const value of [undefined, ""]) {
        it(`${name} ${JSON.stringify(value) ?? "undefined"}`, () => {
          expect(refused({ [name]: value })).toBe(name)
        })
      }
    }

    it("says which setting is missing beside the one that is set", () => {
      expect(sentence({ RESEND_API_KEY: undefined, RESEND_FROM: undefined, SMTP_URL: "smtp://mail.example" })).toBe(
        "SMTP_FROM is missing while SMTP_URL is set: set it to a mail address, such as AirDesign <sign-in@example.com>.",
      )
    })

    it("puts no key into the refusal", () => {
      expect(JSON.stringify(readStartSettings({ ...good, RESEND_FROM: undefined }))).not.toContain("resend-secret")
    })
  })

  it("reports the first bad setting in the order the entry checks them", () => {
    expect(refused({ DECK_DATABASE_URL: undefined, PORT: "abc", PUBLIC_ORIGIN: "app" })).toBe("DECK_DATABASE_URL")
    expect(refused({ PORT: "abc", PUBLIC_ORIGIN: "app" })).toBe("PORT")
    expect(refused({ PUBLIC_ORIGIN: "app", SITE_ORIGIN: "app" })).toBe("PUBLIC_ORIGIN")
    expect(refused({ SITE_ORIGIN: "app", MCP_RESOURCE: "app" })).toBe("SITE_ORIGIN")
    expect(refused({ MCP_RESOURCE: "app", COOKIE_DOMAIN: "a b" })).toBe("MCP_RESOURCE")
  })
})

describe("readStartSettings for Aira", () => {
  const secret = "s".repeat(32)

  it("turns Aira off when no key is set or AIRA is off", () => {
    expect(readStartSettings(good)).toMatchObject({ aira: { on: false, key: undefined } })
    expect(
      readStartSettings({ ...good, AIRA: "off", AIRA_ANTHROPIC_KEY: "test-key-not-real", AIRA_USER_SECRET: secret }),
    ).toMatchObject({ aira: { on: false, key: "test-key-not-real" } })
    expect(readStartSettings({ ...good, AIRA: "off", AIRA_ANTHROPIC_KEY: "test-key-not-real" })).toMatchObject({
      aira: { on: false },
    })
  })

  it("turns Aira on with a key and a secret", () => {
    const vouched = { FORWARD_SECRET: "shared-secret" }
    expect(
      readStartSettings({ ...good, ...vouched, AIRA_ANTHROPIC_KEY: "test-key-not-real", AIRA_USER_SECRET: secret }),
    ).toMatchObject({ aira: { on: true, key: "test-key-not-real", secret } })
    expect(
      readStartSettings({
        ...good,
        ...vouched,
        AIRA: "on",
        AIRA_ANTHROPIC_KEY: "test-key-not-real",
        AIRA_USER_SECRET: secret,
      }),
    ).toMatchObject({ aira: { on: true } })
  })

  it("starts the country check with no front server it can believe, rather than refusing to start", () => {
    const on = { AIRA_ANTHROPIC_KEY: "test-key-not-real", AIRA_USER_SECRET: secret }
    expect(readStartSettings({ ...good, ...on })).toMatchObject({
      aira: { on: true, limits: { countries: true } },
      forwardSecret: undefined,
      believeNoFront: true,
    })
    expect(readStartSettings({ ...good, ...on, FORWARD_SECRET: "shared-secret" })).toMatchObject({
      believeNoFront: false,
    })
    expect(readStartSettings({ ...good, ...on, AIRA_COUNTRY_CHECK: "off" })).toMatchObject({
      aira: { on: true, limits: { countries: false } },
      believeNoFront: false,
    })
    expect(readStartSettings({ ...good, ...on, AIRA: "off" })).toMatchObject({ believeNoFront: false })
    expect(readStartSettings(good)).toMatchObject({ aira: { on: false, limits: { countries: true } } })
  })

  it("refuses an unknown AIRA value and a missing or short secret when Aira is on", () => {
    expect(sentence({ AIRA: "yes" })).toBe("AIRA is neither on nor off: set it to on or off, such as off.")
    expect(sentence({ HISTORY_TRIM: "no" })).toBe(
      "HISTORY_TRIM is neither on nor off: set it to on or off, such as off.",
    )
    expect(readStartSettings({ ...good, HISTORY_TRIM: "off" })).toMatchObject({ trimHistory: false })
    expect(refused({ AIRA_ANTHROPIC_KEY: "test-key-not-real" })).toBe("AIRA_USER_SECRET")
    expect(refused({ AIRA_ANTHROPIC_KEY: "test-key-not-real", AIRA_USER_SECRET: "short" })).toBe("AIRA_USER_SECRET")
  })
})
