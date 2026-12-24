import { readHealthService } from "@airdesign/catalog"
import { expect, it } from "vitest"

import type { AdminFetch } from "./admin-ask.js"
import { openAdminDesk } from "./admin-data.js"
import { healthAsks } from "./admin-health.js"

const now = Date.UTC(2026, 10, 11, 12)
const running = "3e75676211e05486d6d4ff627b78749d2a2d0bdc"
const next = "9c1f0a2be44d7780f1a6f2a90c5f5a5a3e1b7d42"

type World = {
  readonly deployments?: readonly object[]
  readonly found?: readonly object[]
  readonly statuses?: Readonly<Record<string, readonly object[]>>
  readonly issues?: readonly object[]
  readonly results?: (query: string) => readonly (readonly unknown[])[]
  readonly github?: number
}

function asks(world: World, commit: string | undefined = running) {
  const fetch: AdminFetch = async (url, init) => {
    const { hostname, pathname } = new URL(url)
    if (hostname === "sentry.io") return Response.json(world.issues ?? [])
    if (hostname === "us.posthog.com") {
      const { query } = JSON.parse(String(init.body)) as { query: { query: string } }
      return Response.json({ results: world.results?.(query.query) ?? [] })
    }
    if (world.github !== undefined) return new Response(null, { status: world.github })
    const sha = new URL(url).searchParams.get("sha")
    if (sha !== null) return Response.json(world.found ?? [])
    const id = /deployments\/(\d+)\/statuses/.exec(pathname)?.[1]
    return Response.json(id === undefined ? (world.deployments ?? []) : (world.statuses?.[id] ?? []))
  }
  const desk = openAdminDesk(
    {
      settings: {
        emails: ["ana@example.com"],
        sentry: { token: "sentry-not-real", org: "org", projects: ["api"] },
        posthog: { key: "phx-not-real", project: "42", host: "https://us.posthog.com" },
        github: { repo: "owner/repo", token: undefined },
        intercom: undefined,
        linear: undefined,
      },
      team: [],
      fetch,
    },
    () => now,
    [],
    commit,
  )
  if (desk === undefined) throw new Error("No admin desk")
  return healthAsks(desk)
}

const issue = (id: string, firstSeen: string, userCount = 1) => ({
  title: `Error ${id}`,
  culprit: "render(slide)",
  project: { slug: "api" },
  count: "3",
  userCount,
  firstSeen,
  lastSeen: "2026-11-11T11:59:00Z",
  permalink: `https://org.sentry.io/issues/${id}/`,
})

const deployed: World = {
  deployments: [{ id: 5, sha: running, created_at: "2026-11-11T09:00:00Z" }],
  statuses: {
    5: [
      { state: "success", created_at: "2026-11-11T09:02:00Z" },
      { state: "in_progress", created_at: "2026-11-11T09:00:00Z" },
    ],
  },
}
const issues = [
  issue("old", "2026-11-11T09:01:00Z", 9),
  issue("one", "2026-11-11T09:03:00Z"),
  issue("many", "2026-11-11T11:00:00Z", 4),
]

it("marks the errors that started after the deploy, most people first, even after a restart", async () => {
  const answer = await asks({ ...deployed, issues }).sentry()
  expect(readHealthService("sentry", answer)).toMatchObject({
    data: {
      since: "2026-11-11T09:02:00.000Z",
      from: "deploy",
      sinceDeploy: 2,
      older: 1,
      issues: [
        { title: "Error many", people: 4, sinceDeploy: true },
        { title: "Error one", people: 1, sinceDeploy: true },
        { title: "Error old", people: 9, sinceDeploy: false },
      ],
    },
  })
})

it("counts from the server's start when GitHub can't say when it was deployed", async () => {
  const late = [...issues, issue("late", "2026-11-11T12:00:00Z")]
  expect(await asks({ github: 500, issues: late }).sentry()).toMatchObject({
    state: "live",
    data: { since: "2026-11-11T12:00:00.000Z", from: "start", sinceDeploy: 1, older: 3 },
  })
})

it("tells a failed or unfinished newer deploy from the one that is running", async () => {
  const newer = (state: string): World => ({
    deployments: [{ id: 6, sha: next, created_at: "2026-11-11T11:00:00Z" }, ...(deployed.deployments ?? [])],
    statuses: { ...deployed.statuses, 6: [{ state, created_at: "2026-11-11T11:02:00Z" }] },
  })
  const failed = await asks(newer("failure")).github()
  expect(readHealthService("github", failed)).toMatchObject({
    data: {
      live: { commit: running, state: "live", at: "2026-11-11T09:02:00.000Z" },
      newest: { commit: next, state: "failed", at: "2026-11-11T11:02:00.000Z" },
    },
  })
  expect(await asks(newer("in_progress")).github()).toMatchObject({ data: { newest: { state: "running" } } })
  expect(await asks(deployed).github()).toMatchObject({ data: { newest: { commit: running, state: "live" } } })
  expect(await asks(deployed, "local").github()).toMatchObject({ data: { live: null, newest: { commit: running } } })
})

it("keeps the deploy that worked when a later try of the same version failed", async () => {
  const again: World = {
    deployments: [{ id: 6, sha: running, created_at: "2026-11-11T11:00:00Z" }, ...(deployed.deployments ?? [])],
    statuses: { ...deployed.statuses, 6: [{ state: "failure", created_at: "2026-11-11T11:02:00Z" }] },
  }
  expect(await asks(again).github()).toMatchObject({
    data: { live: { at: "2026-11-11T09:02:00.000Z", state: "live" }, newest: { commit: running, state: "failed" } },
  })
})

it("finds the running version's deploy when many newer ones came after it", async () => {
  const buried: World = {
    deployments: [{ id: 6, sha: next, created_at: "2026-11-11T11:00:00Z" }],
    found: deployed.deployments ?? [],
    statuses: { ...deployed.statuses, 6: [{ state: "success", created_at: "2026-11-11T11:02:00Z" }] },
  }
  expect(await asks(buried).github()).toMatchObject({
    data: { live: { commit: running }, newest: { commit: next, state: "live" } },
  })
})

it("answers fourteen days of pauses, with nothing for a day that reported nothing", async () => {
  const answer = await asks({
    results: (query) =>
      query.includes("thread_held")
        ? [["2026-11-10T08:00:00Z", 2091.4, "any /mcp", "none"]]
        : [
            ["2026-11-10", 2251, 1],
            ["2026-11-11", 49, 0],
          ],
  }).posthog()
  const read = readHealthService("posthog", answer)
  if (read?.state !== "live") throw new Error("PostHog did not answer")
  expect(read.data.days).toHaveLength(14)
  expect(read.data.days[0]).toEqual({ day: "2026-10-29", longest: null, held: 0 })
  expect(read.data.days.slice(-2)).toEqual([
    { day: "2026-11-10", longest: 2251, held: 1 },
    { day: "2026-11-11", longest: 49, held: 0 },
  ])
  expect(read.data.pauses).toEqual([{ at: "2026-11-10T08:00:00.000Z", lasted: 2091, route: "any /mcp", tool: null }])
})
