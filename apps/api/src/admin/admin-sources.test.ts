import { describe, expect, it } from "vitest"

import type { AdminSettings } from "../platform/start-settings.js"
import type { AdminFetch, SourceDesk } from "./admin-ask.js"
import {
  githubOverview,
  intercomOverview,
  linearAnswers,
  linearLinks,
  posthogOverview,
  posthogPerson,
  sentryOverview,
  sentryPerson,
  siteVisits,
} from "./admin-sources.js"

const wednesday = Date.UTC(2026, 10, 11, 12)

const every: AdminSettings = {
  emails: ["ana@example.com"],
  sentry: { token: "sentry-not-real", org: "org", projects: ["api", "web"] },
  posthog: { key: "phx-not-real", project: "42", host: "https://us.posthog.com" },
  github: { repo: "owner/repo", token: undefined },
  intercom: { token: "intercom-not-real" },
  linear: "linear-not-real",
}

function desk(fetch: AdminFetch, settings: AdminSettings = every, clock = { at: wednesday }): SourceDesk {
  return {
    settings,
    fetch,
    now: () => clock.at,
    origins: ["https://www.site.example", "https://studio.example"],
    wait: 30,
    kept: new Map(),
    worked: new Map(),
  }
}

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } })
}

const issue = (project: string, count: string, firstSeen: string) => ({
  title: "TypeError: x is undefined",
  culprit: "render(slide)",
  project: { slug: project },
  count,
  userCount: 2,
  lastSeen: "2026-11-11T10:00:00Z",
  firstSeen,
  permalink: `https://org.sentry.io/issues/${count}/`,
})

describe("admin sources", () => {
  it("links feedback to the Linear issue Linear names, and to none without a key", async () => {
    const asked: string[] = []
    const linear = desk(async (url, init) => {
      asked.push(`${url} ${String(init.body)}`)
      return json({
        data: {
          issues: {
            nodes: [
              { id: "f1", url: "https://linear.app/team/issue/FB-12/slow-export" },
              { id: "f2", url: "javascript:alert(1)" },
            ],
          },
        },
      })
    })
    const links = await linearLinks(linear, ["f2", "f1", "f1"])
    expect([...links]).toEqual([["f1", "https://linear.app/team/issue/FB-12/slow-export"]])
    expect(asked).toHaveLength(1)
    expect(asked[0]).toContain('"ids":["f1","f2"]')
    expect(asked[0]).not.toContain("linear-not-real")
    await linearLinks(linear, ["f1", "f2"])
    expect(asked).toHaveLength(1)
    const keyless = desk(async () => json({}), { ...every, linear: undefined })
    expect([...(await linearLinks(keyless, ["f1"]))]).toEqual([])
    const down = desk(async () => new Response(null, { status: 500 }))
    expect([...(await linearLinks(down, ["f1"]))]).toEqual([])
  })

  it("is off with the names of its settings when they are unset", async () => {
    const none: AdminSettings = {
      emails: ["ana@example.com"],
      sentry: undefined,
      posthog: undefined,
      github: undefined,
      intercom: undefined,
      linear: undefined,
    }
    const asked: string[] = []
    const quiet = desk(async (url) => {
      asked.push(url)
      return json({})
    }, none)
    expect(await sentryOverview(quiet)).toEqual({
      state: "off",
      settings: ["SENTRY_READ_TOKEN", "SENTRY_ORG", "SENTRY_PROJECTS"],
    })
    expect(await posthogOverview(quiet, false, 7)).toEqual({
      state: "off",
      settings: ["POSTHOG_READ_KEY", "POSTHOG_PROJECT_ID"],
    })
    expect(await siteVisits(quiet, 30)).toEqual({ state: "off", settings: ["POSTHOG_READ_KEY", "POSTHOG_PROJECT_ID"] })
    expect(await githubOverview(quiet)).toEqual({ state: "off", settings: ["GITHUB_REPO"] })
    expect(await intercomOverview(quiet)).toEqual({ state: "off", settings: ["INTERCOM_ACCESS_TOKEN"] })
    expect(
      await posthogPerson(
        desk(async () => json({})),
        undefined,
        new Date(wednesday),
      ),
    ).toEqual({ state: "off", settings: ["AIRA_USER_SECRET"] })
    expect(asked).toEqual([])
  })

  it("reads Sentry issues across projects, busiest first, and never answers its token", async () => {
    const headers: string[] = []
    const sentry = desk(async (url, init) => {
      headers.push(new Headers(init.headers).get("authorization") ?? "")
      return json(url.includes("/org/api/") ? [issue("api", "40", "2026-11-10T00:00:00Z")] : [])
    })
    const answer = await sentryOverview(sentry)
    expect(answer).toMatchObject({
      state: "live",
      data: { unresolved: 1, issues: [{ events: 40, people: 2, fresh: true, where: "render(slide)", project: "api" }] },
      link: "https://org.sentry.io/issues/?query=is%3Aunresolved",
    })
    expect(headers).toEqual(["Bearer sentry-not-real", "Bearer sentry-not-real"])
    expect(JSON.stringify(answer)).not.toContain("sentry-not-real")
  })

  it("marks an issue first seen over a week ago as not fresh", async () => {
    const answer = await sentryOverview(desk(async () => json([issue("api", "3", "2026-11-01T00:00:00Z")])))
    expect(answer).toMatchObject({ state: "live", data: { issues: [{ fresh: false }, { fresh: false }] } })
  })

  it.each([
    ["refused", () => new Response("sentry-not-real is not valid", { status: 401 })],
    ["refused", () => new Response("no", { status: 403 })],
    ["limited", () => new Response("no", { status: 429 })],
    ["limited", () => new Response("no", { status: 403, headers: { "x-ratelimit-remaining": "0" } })],
    ["limited", () => new Response("no", { status: 400, headers: { "x-ratelimit-requests-remaining": "0" } })],
    ["down", () => new Response("no", { status: 503 })],
    ["unexpected", () => new Response("no", { status: 404 })],
    ["unexpected", () => new Response(null, { status: 302, headers: { location: "https://evil.example/" } })],
    ["unexpected", () => new Response("<html>")],
    ["unexpected", () => Response.json({ issues: [] })],
    ["unexpected", () => Response.json([{ title: "An issue without its dates" }])],
  ])("says %s and nothing the service wrote", async (reason, response) => {
    expect(await sentryOverview(desk(async () => response()))).toEqual({
      state: "unreachable",
      reason,
      worked: null,
    })
  })

  it("says down when no connection opens, and slow when the wait runs out", async () => {
    const lost = desk(async () => {
      throw new TypeError("connect ECONNREFUSED 10.0.0.5:443")
    })
    expect(await sentryOverview(lost)).toEqual({ state: "unreachable", reason: "down", worked: null })
    const slow: AdminFetch = (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(new Error("aborted")))
      })
    expect(await githubOverview(desk(slow))).toEqual({ state: "unreachable", reason: "slow", worked: null })
  })

  it("calls a changed answer unexpected instead of showing nothing wrong", async () => {
    const changed = desk(async () => Response.json({ message: "moved" }))
    for (const read of [
      () => sentryOverview(changed),
      () => posthogOverview(changed, true, 7),
      () => githubOverview(changed),
      () => intercomOverview(changed),
      () => linearAnswers(changed),
    ])
      expect(await read()).toMatchObject({ state: "unreachable", reason: "unexpected" })
  })

  it("says when a service last worked, whichever of its questions was answered", async () => {
    const clock = { at: wednesday }
    let status = 200
    const sentry = desk(async () => Response.json([], { status }), every, clock)
    await sentryPerson(sentry, "ana@example.com", new Date(wednesday))
    clock.at += 120_000
    status = 401
    expect(await sentryOverview(sentry)).toEqual({
      state: "unreachable",
      reason: "refused",
      worked: "2026-11-11T12:00:00.000Z",
    })
  })

  it("keeps inner addresses, passwords and stack lines out of an error's words", async () => {
    const title = [
      "Error: connect postgres://api:hunter2@db.railway.internal:5432/deck",
      "    at Socket.connect (/app/server.js:12:3)",
    ].join("\n")
    const where = "redis.railway.internal:6379 10.0.0.5:5432 fd12:3456:789a::1 localhost:3000 token=abc123"
    const answer = await sentryOverview(
      desk(async () => json([{ ...issue("api", "3", "2026-11-01T00:00:00Z"), title, culprit: where }])),
    )
    expect(answer).toMatchObject({ state: "live", data: { issues: [{ title: "Error: connect [Filtered]" }, {}] } })
    expect(JSON.stringify(answer)).not.toMatch(/hunter2|internal|10\.0|fd12|localhost|abc123|server\.js/)
  })

  it.each([
    ['Refused {"token":"sekret1","password":"hunter2"}', /sekret1|hunter2/],
    ["Incorrect API key provided: sk-ant-api03-notreal99", /notreal/],
    ["bad key phx_notreal1234567", /notreal/],
    ["jwt eyJhbGciOiJub25l.eyJzdWIiOiJ4.c2ln", /eyJ/],
    ["client_secret: notreal, retry", /notreal/],
    ["Authorization: Bearer notreal123", /notreal/],
    ["postgres://api:hunter2/x", /hunter2/],
    ["connect 100.64.0.12:5432 and 0.0.0.0:3000", /100\.64|0\.0\.0/],
    ["fetch http://api:8080/decks failed", /8080|\/\/api/],
    ["TypeError: x at open (/app/server.js:12:3)", /server\.js|12:3/],
    ["\n\n  Error: late words", /^\s/],
    ["Bad API key: notreal", /notreal/],
    ['Refused {"api.key":"notreal"}', /notreal/],
    ["bad env ENCRYPTION_KEY=notreal", /notreal/],
    ['Refused {"sessionId":"notreal"}', /notreal/],
    ["bad env AWS_SECRET_ACCESS_KEY=notreal", /notreal/],
    ['Refused {"secretKey":"notreal","passwordHash":"alsonot"}', /notreal|alsonot/],
    ['Upstream said {\\"password\\":\\"notreal\\"}', /notreal/],
    ["Could not reach api.railway.internal. Retrying", /railway/],
    ["Could not reach 10.0.0.5. Retrying", /10\.0/],
    ["connect ECONNREFUSED db:5432", /db/],
    ["getaddrinfo ENOTFOUND postgres", /postgres/],
    ["connect ECONNREFUSED ::1:5432", /5432/],
    ["cache redis:6379 is gone", /redis/],
    ["Authorization: Token notreal123", /notreal/],
    ["sent Cookie: a=b; sid=notreal", /notreal|sid/],
    ['password="hunter2 two" end', /hunter2|two/],
    ["postgres://bo:p'w@h.example.com/x", /p'w|example/],
    ["login bo:notreal@db.example.com:5432", /notreal/],
    ["Error in server.js:12:3", /server/],
    ['File "/app/main.py", line 12', /main/],
  ])("shows %j without its secret, address or stack", async (title, hidden) => {
    const raw = { ...issue("api", "3", "2026-11-01T00:00:00Z"), title, culprit: "openDeck(editor)" }
    const answer = await sentryOverview(desk(async () => json([raw])))
    if (answer.state !== "live") throw new Error("Sentry did not answer")
    expect(answer.data.issues[0]?.title).not.toMatch(hidden)
    expect(answer.data.issues[0]?.title).not.toBe("")
    expect(answer.data.issues[0]?.where).toBe("openDeck(editor)")
  })

  it.each([
    "TypeError: Cannot read properties of undefined (reading 'slides') at line 3",
    "Export failed at 12:30:45 because the font was missing",
    "TokenExpiredError: the link is too old",
    "Unable to read https://fonts.example.com/family/Inter today",
    "max_tokens: 5000 is over the limit",
    "Unexpected token < in the answer",
  ])("leaves the ordinary words of %j alone", async (title) => {
    const answer = await sentryOverview(
      desk(async () => json([{ ...issue("api", "3", "2026-11-01T00:00:00Z"), title, culprit: "GET /fonts/family" }])),
    )
    expect(answer).toMatchObject({ data: { issues: [{ title, where: "GET /fonts/family" }, {}] } })
  })

  it("calls a row without its counts an unexpected answer, not zero", async () => {
    const bare = { ...issue("api", "3", "2026-11-01T00:00:00Z"), count: undefined }
    expect(await sentryOverview(desk(async () => json([bare])))).toMatchObject({ reason: "unexpected" })
  })

  it.each([
    ["RATELIMITED", "limited"],
    ["AUTHENTICATION_ERROR", "refused"],
  ])("reads Linear's %s as %s", async (code, reason) => {
    const said = () => Response.json({ errors: [{ extensions: { code } }] }, { status: 400 })
    expect(await linearAnswers(desk(async () => said()))).toMatchObject({ state: "unreachable", reason })
  })

  it("keeps an answer for a minute and asks again after it", async () => {
    let calls = 0
    const clock = { at: wednesday }
    const kept = desk(
      async () => {
        calls += 1
        return json({ results: [["mcp_tool_called", "deck_edit", 3]] })
      },
      every,
      clock,
    )
    await posthogOverview(kept, true, 7)
    await posthogOverview(kept, true, 7)
    expect(calls).toBe(1)
    clock.at += 59_000
    await posthogOverview(kept, true, 7)
    expect(calls).toBe(1)
    await posthogOverview(kept, false, 7)
    expect(calls).toBe(2)
    clock.at += 2_000
    await posthogOverview(kept, true, 7)
    expect(calls).toBe(3)
  })

  it("does not keep a failure", async () => {
    let calls = 0
    const failing = desk(async () => {
      calls += 1
      return new Response("", { status: 502 })
    })
    await intercomOverview(failing)
    await intercomOverview(failing)
    expect(calls).toBe(4)
  })

  it("counts the period's exports and tool calls in PostHog, from its first day", async () => {
    const bodies: string[] = []
    const answer = await posthogOverview(
      desk(async (_url, init) => {
        bodies.push(String(init.body))
        return json({
          results: [
            ["mcp_tool_called", "deck_edit", 6],
            ["mcp_tool_called", "deck_read", 4],
            ["deck_exported", "pptx", 2],
            ["deck_exported", null, 1],
          ],
        })
      }),
      true,
      30,
    )
    expect(answer).toEqual({
      state: "live",
      data: {
        exports: 3,
        formats: [
          { format: "pdf", count: 1 },
          { format: "pptx", count: 2 },
        ],
        toolCalls: 10,
        topTool: { name: "deck_edit", share: 0.6 },
      },
      link: "https://us.posthog.com/project/42",
    })
    expect(JSON.parse(bodies[0] ?? "{}")).toMatchObject({ query: { values: { from: "2026-10-13T00:00:00.000Z" } } })
    expect(bodies[0]).toContain("properties.internal")
  })

  it("counts the period's site visits by the site that sent them and the page they opened", async () => {
    const bodies: string[] = []
    const visits = desk(async (_url, init) => {
      bodies.push(String(init.body))
      return json({
        results: [
          ["all", "", 12],
          ["page", "/", 9],
          ["site", "", 8],
          ["site", "news.example.com", 4],
          ["page", "/pricing/", 3],
        ],
      })
    })
    expect(await siteVisits(visits, 30)).toEqual({
      state: "live",
      data: {
        total: 12,
        sites: [
          { site: null, visits: 8 },
          { site: "news.example.com", visits: 4 },
        ],
        pages: [
          { page: "/", visits: 9 },
          { page: "/pricing/", visits: 3 },
        ],
      },
      link: "https://us.posthog.com/project/42/web",
    })
    expect(bodies).toHaveLength(1)
    expect(JSON.parse(bodies[0] ?? "{}")).toMatchObject({
      query: { values: { from: "2026-10-13T00:00:00.000Z", own: "site.example studio.example" } },
    })
    expect(bodies[0]).toContain("where not arrayExists(own -> site = own or endsWith(site, concat('.', own))")
  })

  it("asks for the visits of each period on its own", async () => {
    const asked: unknown[] = []
    const visits = desk(async (_url, init) => {
      asked.push(JSON.parse(String(init.body)))
      return json({ results: [] })
    })
    await siteVisits(visits, 7)
    await siteVisits(visits, 90)
    await siteVisits(visits, 7)
    expect(asked).toMatchObject([
      { query: { values: { from: "2026-11-05T00:00:00.000Z" } } },
      { query: { values: { from: "2026-08-14T00:00:00.000Z" } } },
    ])
  })

  it("answers no visits when PostHog has none, and unreachable when it fails", async () => {
    expect(
      await siteVisits(
        desk(async () => json({ results: [] })),
        30,
      ),
    ).toMatchObject({
      state: "live",
      data: { total: 0, sites: [], pages: [] },
    })
    expect(
      await siteVisits(
        desk(async () => new Response("", { status: 429 })),
        30,
      ),
    ).toEqual({
      state: "unreachable",
      reason: "limited",
      worked: null,
    })
  })

  it("links Intercom conversations into the inbox of the token's app", async () => {
    const answer = await intercomOverview(
      desk(async (url) =>
        json(
          url.endsWith("/me")
            ? { app: { id_code: "abc123" } }
            : { total_count: 7, conversations: [{ id: "9", updated_at: 1_762_862_400, title: "<p>Export broke</p>" }] },
        ),
      ),
    )
    expect(answer).toEqual({
      state: "live",
      data: {
        open: 7,
        conversations: [
          {
            at: "2025-11-11T12:00:00.000Z",
            title: "Export broke",
            link: "https://app.intercom.com/a/inbox/abc123/inbox/conversation/9",
          },
        ],
      },
      link: "https://app.intercom.com/a/inbox/abc123/inbox",
    })
  })

  it("reads the last deploy and the last ten checks on main", async () => {
    const answer = await githubOverview(
      desk(async (url) =>
        json(
          url.includes("/statuses")
            ? [{ state: "success" }]
            : url.includes("/deployments")
              ? [{ id: 5, created_at: "2026-11-11T09:00:00Z", environment: "production", sha: "4acc95d3ec11" }]
              : { workflow_runs: [{ conclusion: "success" }, { conclusion: "failure" }, { conclusion: "success" }] },
        ),
      ),
    )
    expect(answer).toMatchObject({
      state: "live",
      data: {
        deploy: { at: "2026-11-11T09:00:00.000Z", title: "production at 4acc95d", ok: true },
        checks: { passed: 2, total: 3 },
      },
    })
  })
})
