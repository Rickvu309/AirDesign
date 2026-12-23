import { describe, expect, it } from "vitest"

import type { AdminSettings } from "../platform/start-settings.js"
import {
  githubOverview,
  intercomOverview,
  linearLinks,
  posthogOverview,
  posthogPerson,
  sentryOverview,
  type AdminFetch,
  type SourceDesk,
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
  return { settings, fetch, now: () => clock.at, wait: 30, kept: new Map() }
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
    expect(await posthogOverview(quiet, false)).toEqual({
      state: "off",
      settings: ["POSTHOG_READ_KEY", "POSTHOG_PROJECT_ID"],
    })
    expect(await githubOverview(quiet)).toEqual({ state: "off", settings: ["GITHUB_REPO"] })
    expect(await intercomOverview(quiet)).toEqual({ state: "off", settings: ["INTERCOM_ACCESS_TOKEN"] })
    expect(
      await posthogPerson(
        desk(async () => json({})),
        undefined,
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

  it("answers unreachable when a source fails or is slower than its wait", async () => {
    expect(await sentryOverview(desk(async () => new Response("no", { status: 500 })))).toEqual({
      state: "unreachable",
    })
    const slow: AdminFetch = (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(new Error("aborted")))
      })
    expect(await githubOverview(desk(slow))).toEqual({ state: "unreachable" })
  })

  it("keeps an answer for a minute and asks again after it", async () => {
    let calls = 0
    const clock = { at: wednesday }
    const kept = desk(
      async () => {
        calls += 1
        return json({ results: [[3, 10]] })
      },
      every,
      clock,
    )
    await posthogOverview(kept, true)
    await posthogOverview(kept, true)
    expect(calls).toBe(2)
    clock.at += 59_000
    await posthogOverview(kept, true)
    expect(calls).toBe(2)
    await posthogOverview(kept, false)
    expect(calls).toBe(4)
    clock.at += 2_000
    await posthogOverview(kept, true)
    expect(calls).toBe(6)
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

  it("counts this week's exports and tool calls in PostHog, from Monday", async () => {
    const bodies: string[] = []
    const answer = await posthogOverview(
      desk(async (_url, init) => {
        bodies.push(String(init.body))
        return json({ results: bodies.length === 1 ? [[3, 10]] : [["deck_edit", 4]] })
      }),
      true,
    )
    expect(answer).toEqual({
      state: "live",
      data: { exports: 3, toolCalls: 10, topTool: { name: "deck_edit", share: 0.4 } },
      link: "https://us.posthog.com/project/42",
    })
    expect(JSON.parse(bodies[0] ?? "{}")).toMatchObject({ query: { values: { monday: "2026-11-09T00:00:00.000Z" } } })
    expect(bodies[0]).toContain("properties.internal")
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
