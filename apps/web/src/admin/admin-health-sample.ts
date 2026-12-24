import type { AdminHealth } from "@airdesign/catalog"
import type { HealthServices } from "./admin-health"
import type { AdminService } from "./admin-services"

const sentryLink = "https://sentry.example.com/issues/"
const deployLink = "https://github.example.com/commit/"
const running = "3e75676211e05486d6d4ff627b78749d2a2d0bdc"
const broken = "9c1f0a2be44d7780f1a6f2a90c5f5a5a3e1b7d42"

export const sampleHealth: AdminHealth = {
  at: "2026-12-24T11:40:00Z",
  version: "0.1.0",
  commit: running,
  started: "2026-12-24T10:20:20Z",
}

function served<Source>(source: Source): AdminService<Source> {
  return { source, again: () => undefined }
}

const daily = [285, 688, 2251, 1003, 302, 901, 1180, 221, 49, 59, 119, 267, 253, 1055]
const days = daily.map((longest, at) => ({
  day: `2026-12-${String(at + 11)}`,
  longest,
  held: longest > 2_000 ? 1 : 0,
}))

const older = [
  {
    title: "ReferenceError: Can't find variable: zaloJSV2",
    where: "/community",
    project: "web",
    events: 7,
    people: 2,
    first: "2026-12-05T05:00:00Z",
    seen: "2026-12-22T05:00:00Z",
    sinceDeploy: false,
    link: `${sentryLink}2`,
  },
  {
    title: "TypeError: fetch failed",
    where: "GET /fonts/family",
    project: "api",
    events: 2,
    people: 2,
    first: "2026-12-10T05:00:00Z",
    seen: "2026-12-11T05:00:00Z",
    sinceDeploy: false,
    link: `${sentryLink}3`,
  },
]

const live = { commit: running, at: "2026-12-24T10:20:33Z", state: "live" as const, link: `${deployLink}${running}` }

export const sampleHealthServices: HealthServices = {
  sentry: served({
    state: "live",
    link: sentryLink,
    data: { since: "2026-12-24T10:20:20Z", from: "deploy", sinceDeploy: 0, older: 2, issues: older },
  }),
  posthog: served({
    state: "live",
    link: "https://posthog.example.com/project/1",
    data: {
      days,
      pauses: [{ at: "2026-12-13T16:15:30Z", lasted: 2091, route: "any /mcp", tool: "airdesign_view_since" }],
    },
  }),
  github: served({ state: "live", link: "https://github.example.com/deployments", data: { live, newest: live } }),
  intercom: served({ state: "off", settings: ["INTERCOM_ACCESS_TOKEN"] }),
  linear: served({ state: "live", data: {} }),
}

export const sampleHealthServicesTrouble: HealthServices = {
  sentry: served({
    state: "live",
    link: sentryLink,
    data: {
      since: "2026-12-24T10:20:20Z",
      from: "deploy",
      sinceDeploy: 2,
      older: 2,
      issues: [
        {
          title: "TypeError: Cannot read properties of undefined (reading 'slides')",
          where: "openDeck(editor)",
          project: "web",
          events: 14,
          people: 3,
          first: "2026-12-24T10:31:00Z",
          seen: "2026-12-24T11:35:00Z",
          sinceDeploy: true,
          link: `${sentryLink}8`,
        },
        {
          title: "Error: the export stopped before the last slide",
          where: "POST /export",
          project: "api",
          events: 1,
          people: 1,
          first: "2026-12-24T11:02:00Z",
          seen: "2026-12-24T11:02:00Z",
          sinceDeploy: true,
          link: `${sentryLink}9`,
        },
        ...older,
      ],
    },
  }),
  posthog: served({ state: "unreachable", reason: "refused", worked: "2026-12-24T10:52:00Z" }),
  github: served({
    state: "live",
    link: "https://github.example.com/deployments",
    data: {
      live,
      newest: { commit: broken, at: "2026-12-24T11:21:00Z", state: "failed", link: `${deployLink}${broken}` },
    },
  }),
  intercom: served({ state: "unreachable", reason: "limited", worked: "2026-12-24T11:38:00Z" }),
  linear: served({ state: "unreachable", reason: "unexpected", worked: null }),
}

const waiting = { source: { state: "waiting" }, again: () => undefined } as const

export const sampleHealthServicesWaiting: HealthServices = {
  sentry: waiting,
  posthog: waiting,
  github: waiting,
  intercom: waiting,
  linear: waiting,
}

export const sampleHealthServicesOff: HealthServices = {
  sentry: served({ state: "off", settings: ["SENTRY_READ_TOKEN", "SENTRY_ORG", "SENTRY_PROJECTS"] }),
  posthog: served({ state: "off", settings: ["POSTHOG_READ_KEY", "POSTHOG_PROJECT_ID"] }),
  github: served({ state: "off", settings: ["GITHUB_REPO"] }),
  intercom: served({ state: "off", settings: ["INTERCOM_ACCESS_TOKEN"] }),
  linear: served({ state: "off", settings: ["LINEAR_API_KEY"] }),
}
