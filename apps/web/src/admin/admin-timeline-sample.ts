import type { AdminPersonView, AdminTimelineEntry } from "@airdesign/catalog"

const span = { since: "2026-09-25T00:00:00Z", now: "2026-12-23T03:34:00Z", cut: false }

export const sampleTimeline: AdminPersonView["timeline"] = {
  ...span,
  entries: [
    {
      kind: "agent",
      at: "2026-12-22T08:31:00Z",
      until: "2026-12-22T08:40:00Z",
      count: 8,
      files: 1,
      agent: "Claude Code",
    },
    { kind: "edits", at: "2026-12-22T08:20:00Z", until: "2026-12-22T08:25:00Z", count: 12, files: 2 },
    {
      kind: "feedback",
      at: "2026-12-22T07:12:00Z",
      text: "The bar chart loses my colours when I paste new numbers.\n\nCan it keep them?",
      sender: "person",
      link: null,
      issue: "ad-12",
    },
    {
      kind: "aira",
      at: "2026-12-22T07:04:00Z",
      until: "2026-12-22T07:04:20Z",
      count: 2,
      outcome: "failed",
      cost: 0,
    },
    {
      kind: "aira",
      at: "2026-12-22T06:58:00Z",
      until: "2026-12-22T07:03:00Z",
      count: 3,
      outcome: "finished",
      cost: 180_000_000,
    },
    { kind: "disconnected", at: "2026-12-19T03:20:00Z", agent: "Cursor" },
    { kind: "connected", at: "2026-12-19T03:12:00Z", agent: "Codex" },
    { kind: "files", at: "2026-12-19T02:46:00Z", until: "2026-12-19T02:58:00Z", count: 2, product: "deck" },
    {
      kind: "credits",
      at: "2026-12-04T09:00:00Z",
      change: "added",
      cents: 1000,
      note: "Thanks for testing the chart tools",
      by: "kai@example.com",
    },
    { kind: "agent", at: "2026-12-03T10:00:00Z", until: "2026-12-03T11:20:00Z", count: 21, files: 3, agent: "Codex" },
    { kind: "edits", at: "2026-11-18T03:00:00Z", until: "2026-11-18T04:10:00Z", count: 96, files: 1 },
    { kind: "signed up", at: "2026-11-18T02:50:00Z" },
  ],
}

export const sampleErrors: AdminTimelineEntry[] = [
  {
    kind: "error",
    at: "2026-12-22T08:22:00Z",
    until: "2026-12-22T08:23:00Z",
    count: 3,
    title: "TypeError: Failed to fetch",
    project: "web",
    link: "https://sentry.example.com/issues/4",
  },
]

export const sampleReplays: AdminTimelineEntry[] = [
  { kind: "did", at: "2026-12-22T08:24:00Z", what: "exported" },
  { kind: "replay", at: "2026-12-22T08:19:00Z", seconds: 360, link: "https://posthog.example.com/replay/1" },
  { kind: "replay", at: "2026-12-19T02:45:00Z", seconds: 660, link: "https://posthog.example.com/replay/2" },
]

const busyStart = Date.parse("2026-12-23T02:00:00Z")
const busyDays = Array.from({ length: 90 }, (_, back): AdminTimelineEntry[] => {
  const at = (minutes: number) => new Date(busyStart - back * 86_400_000 + minutes * 60_000).toISOString()
  return [
    { kind: "agent", at: at(80), until: at(130), count: 14, files: 2, agent: "Claude" },
    { kind: "aira", at: at(50), until: at(70), count: 9, outcome: "finished", cost: 410_000_000 },
    { kind: "edits", at: at(3), until: at(45), count: 140, files: 3 },
    { kind: "files", at: at(1), until: at(1), count: 1, product: "deck" },
    { kind: "replay", at: at(0), seconds: 2_700, link: `https://posthog.example.com/replay/${back}` },
  ]
}).flat()

export const sampleTimelineBusy: AdminPersonView["timeline"] = { ...span, entries: busyDays }

export const sampleTimelineEmpty: AdminPersonView["timeline"] = { ...span, entries: [] }
