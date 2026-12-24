import type { AdminCreditEntry, AdminOverview, AdminPeople, AdminPerson, AdminPersonView } from "@airdesign/catalog"
import type { AdminCreditDesk } from "./admin-load"
import type { AdminService, OverviewServices, PersonServices } from "./admin-services"

const sentryLink = "https://sentry.example.com/issues/"

function person(name: string, email: string, fields: Partial<Omit<AdminPerson, "name" | "email">> = {}): AdminPerson {
  return {
    name,
    email,
    stage: "never-started",
    signedUp: null,
    lastActive: null,
    activeDays: 0,
    decks: 0,
    slides: 0,
    airaTurns: 0,
    airaCost: 0,
    agents: [],
    team: false,
    ...fields,
  }
}

export const samplePeople: AdminPeople = {
  hidden: 4,
  people: [
    person("Ben Ito", "ben@example.com", {
      stage: "quiet",
      signedUp: "2026-11-14T03:00:00Z",
      lastActive: "2026-12-04T15:44:00Z",
      activeDays: 6,
      decks: 8,
      slides: 45,
      airaTurns: 49,
      airaCost: 1_010_000_000,
      agents: ["Claude"],
    }),
    person("Ana Ruiz", "ana@example.com", {
      stage: "active",
      activeDays: 17,
      lastActive: "2026-12-22T08:40:00Z",
      decks: 5,
      slides: 42,
      airaTurns: 45,
      airaCost: 2_700_000_000,
      agents: ["Claude Code", "Codex"],
    }),
    person("Mia Chen", "mia@example.com", {
      stage: "new",
      activeDays: 2,
      signedUp: "2026-12-22T02:00:00Z",
      lastActive: "2026-12-22T08:50:00Z",
      decks: 2,
      slides: 2,
      airaTurns: 29,
      airaCost: 1_800_000_000,
    }),
    person("Leo Park", "leo@example.com", { signedUp: "2026-12-21T04:00:00Z", lastActive: "2026-12-21T05:10:00Z" }),
    person("Sam Okafor", "sam@example.com", {
      stage: "active",
      activeDays: 9,
      lastActive: "2026-12-17T09:13:00Z",
      decks: 5,
      slides: 53,
      airaTurns: 61,
      airaCost: 2_680_000_000,
      agents: ["Claude", "Claude Code"],
    }),
    person("", "noname@example.com"),
  ],
}

export const sampleOverview: AdminOverview = {
  at: "2026-12-23T03:34:00Z",
  people: 11,
  newPeople: 2,
  active: 2,
  decks: 27,
  newDecks: 5,
  connected: 5,
  agents: ["Claude", "Claude Code", "Codex"],
  airaCost: { month: "2026-12", people: 8_960_000_000, all: 32_170_000_000 },
  weeks: [
    { monday: "2026-11-16", people: 0, partial: false },
    { monday: "2026-11-23", people: 1, partial: false },
    { monday: "2026-11-30", people: 5, partial: false },
    { monday: "2026-12-07", people: 2, partial: false },
    { monday: "2026-12-14", people: 3, partial: false },
    { monday: "2026-12-21", people: 2, partial: true },
  ],
  funnel: { signedUp: 11, madeDeck: 8, usedAira: 6, connected: 5 },
  hidden: 4,
  needsYou: {
    total: 5,
    people: [
      {
        email: "ana@example.com",
        name: "Ana Ruiz",
        needs: [
          {
            kind: "feedback",
            at: "2026-12-22T07:12:00Z",
            words:
              "The bar chart keeps its old colors after I change the style. I expected it to follow, like the text does.",
            from: "person",
            count: 1,
          },
          { kind: "allowance", spent: 3_980_000_000, allowed: 4_000_000_000, credits: 0 },
        ],
      },
      {
        email: "mia@example.com",
        name: "Mia Chen",
        needs: [{ kind: "aira-failed", at: "2026-12-22T08:50:00Z", count: 3 }],
      },
      {
        email: "leo@example.com",
        name: "Leo Park",
        needs: [{ kind: "never-started", at: "2026-12-21T04:00:00Z" }],
      },
      {
        email: "noname@example.com",
        name: "",
        needs: [{ kind: "never-started", at: "2026-12-19T04:00:00Z" }],
      },
      {
        email: "kai@example.com",
        name: "Kai Lind",
        needs: [{ kind: "quiet", at: "2026-12-04T09:13:00Z", days: 6 }],
      },
    ],
  },
  feedback: [
    {
      at: "2026-12-22T07:12:00Z",
      email: "ana@example.com",
      words:
        "The bar chart keeps its old colors after I change the style. I expected it to follow, like the text does.",
      from: "person",
      issue: "ad-12",
    },
    {
      at: "2026-12-12T02:30:00Z",
      email: "ben@example.com",
      words: "insert() refused a table with 14 rows, and the note did not say what the limit is.",
      from: "agent",
      issue: null,
    },
  ],
}

function served<Source>(source: Source): AdminService<Source> {
  return { source, again: () => undefined }
}

export const sampleServices: OverviewServices = {
  sentry: served({
    state: "live",
    link: sentryLink,
    data: {
      unresolved: 8,
      issues: [
        {
          title: "Large HTTP payload",
          where: "tools/call airdesign_execute",
          project: "api",
          events: 3,
          people: 1,
          seen: "2026-12-22T05:00:00Z",
          fresh: true,
          link: `${sentryLink}1`,
        },
        {
          title: "ReferenceError: Can't find variable: zaloJSV2",
          where: "/community",
          project: "web",
          events: 7,
          people: 2,
          seen: "2026-12-08T05:00:00Z",
          fresh: false,
          link: `${sentryLink}2`,
        },
        {
          title: "TypeError: fetch failed",
          where: "GET /fonts/family",
          project: "api",
          events: 2,
          people: 2,
          seen: "2026-12-11T05:00:00Z",
          fresh: false,
          link: `${sentryLink}3`,
        },
      ],
    },
  }),
  posthog: served({
    state: "live",
    data: { exports: 6, toolCalls: 412, topTool: { name: "airdesign_execute", share: 0.61 } },
  }),
  github: served({
    state: "live",
    data: {
      deploy: {
        at: "2026-12-23T01:52:00Z",
        title: "Have agents judge each slide full size",
        ok: true,
        link: "https://github.example.com/deploys/1",
      },
      checks: { passed: 9, total: 10, link: "https://github.example.com/actions" },
    },
  }),
  intercom: served({ state: "off", settings: ["INTERCOM_ACCESS_TOKEN"] }),
  links: new Map([["ad-12", "https://linear.example.com/issue/AD-12"]]),
}

export const sampleServicesOff: OverviewServices = {
  ...sampleServices,
  sentry: served({ state: "off", settings: ["SENTRY_READ_TOKEN", "SENTRY_ORG"] }),
  posthog: served({ state: "off", settings: ["POSTHOG_READ_KEY", "POSTHOG_PROJECT_ID"] }),
  github: served({ state: "off", settings: ["GITHUB_REPO"] }),
  intercom: served({ state: "off", settings: ["INTERCOM_ACCESS_TOKEN"] }),
}

export const sampleServicesUnreachable: OverviewServices = {
  ...sampleServices,
  sentry: served({ state: "unreachable", reason: "refused", worked: "2026-12-23T01:10:00Z" }),
  posthog: served({ state: "unreachable", reason: "slow", worked: "2026-12-23T01:10:00Z" }),
  github: served({ state: "unreachable", reason: "unexpected", worked: "2026-12-23T01:10:00Z" }),
  intercom: served({
    state: "live",
    data: {
      open: 1,
      conversations: [
        { at: "2026-12-22T03:00:00Z", title: "Can I export to PowerPoint?", link: "https://intercom.example.com/1" },
      ],
    },
  }),
}

const waiting = { source: { state: "waiting" }, again: () => undefined } as const

export const sampleServicesWaiting: OverviewServices = {
  sentry: waiting,
  posthog: waiting,
  github: waiting,
  intercom: waiting,
  links: new Map(),
}

export const sampleServicesEmpty: OverviewServices = {
  sentry: served({ state: "live", data: { unresolved: 0, issues: [] } }),
  posthog: served({ state: "live", data: { exports: 0, toolCalls: 0, topTool: null } }),
  github: served({ state: "live", data: { deploy: null, checks: null } }),
  intercom: served({ state: "live", data: { open: 0, conversations: [] } }),
  links: new Map(),
}

export const sampleOverviewEmpty: AdminOverview = {
  ...sampleOverview,
  people: 0,
  newPeople: 0,
  active: 0,
  decks: 0,
  newDecks: 0,
  connected: 0,
  agents: [],
  airaCost: { month: "2026-12", people: 0, all: 0 },
  weeks: sampleOverview.weeks.map((week) => ({ ...week, people: 0 })),
  funnel: { signedUp: 0, madeDeck: 0, usedAira: 0, connected: 0 },
  hidden: 0,
  needsYou: { total: 0, people: [] },
  feedback: [],
}

export const samplePerson: AdminPersonView = {
  person: samplePeople.people[1]!,
  credits: 0,
  creditHistory: [],
  week: { spent: 2_350_000_000, allowed: 4_000_000_000 },
  agents: [
    { name: "Claude Code", connected: null },
    { name: "Codex", connected: "2026-12-19T03:12:00Z" },
  ],
  activity: [
    { day: "2026-12-22", kind: "aira", count: 3, cost: 180_000_000 },
    { day: "2026-12-22", kind: "edits", count: 12 },
    { day: "2026-12-22", kind: "agent", count: 8, agent: "Claude Code" },
    { day: "2026-12-19", kind: "connected", count: 1, agent: "Codex" },
    { day: "2026-12-19", kind: "decks", count: 2 },
  ],
  feedback: sampleOverview.feedback.slice(0, 1),
}

export const samplePersonServices: PersonServices = {
  sentry: served({ state: "live", link: sentryLink, data: { unresolved: 0, issues: [] } }),
  posthog: served({
    state: "live",
    data: {
      replays: [
        { at: "2026-12-22T08:19:00Z", seconds: 360, link: "https://posthog.example.com/replay/1" },
        { at: "2026-12-19T02:45:00Z", seconds: 660, link: "https://posthog.example.com/replay/2" },
      ],
      events: [
        { at: "2026-12-22T08:21:00Z", event: "deck exported" },
        { at: "2026-12-19T02:47:00Z", event: "template picked" },
      ],
    },
  }),
  intercom: served({ state: "off", settings: ["INTERCOM_ACCESS_TOKEN"] }),
  links: sampleServices.links,
}

export const samplePersonQuiet: AdminPersonView = {
  person: samplePeople.people[5]!,
  credits: 1500,
  creditHistory: [],
  week: { spent: 0, allowed: 4_000_000_000 },
  agents: [],
  activity: [],
  feedback: [],
}

export const samplePersonServicesQuiet: PersonServices = {
  sentry: served({ state: "unreachable", reason: "down", worked: "2026-12-23T01:10:00Z" }),
  posthog: served({ state: "off", settings: ["POSTHOG_READ_KEY", "POSTHOG_PROJECT_ID"] }),
  intercom: served({ state: "unreachable", reason: "limited", worked: "2026-12-23T01:10:00Z" }),
  links: new Map(),
}

export const sampleCreditHistory: AdminCreditEntry[] = [
  {
    id: "41",
    at: "2026-12-23T03:41:00Z",
    kind: "added",
    cents: 1000,
    note: "Thanks for testing the chart tools",
    by: "kai@example.com",
    left: 1000,
  },
  { id: "40", at: "2026-12-20T02:00:00Z", kind: "taken back", cents: -500, by: "kai@example.com", entry: "38" },
  { id: "39", at: "2026-12-19T09:00:00Z", kind: "reset", cents: -500 },
  { id: "38", at: "2026-12-18T02:00:00Z", kind: "added", cents: 1000, by: "kai@example.com", left: 0 },
]

export const samplePersonCredited: AdminPersonView = {
  ...samplePerson,
  credits: 1000,
  creditHistory: sampleCreditHistory,
}

export const sampleDesk: AdminCreditDesk = {
  once: () => "sample",
  addCredits: async () => ({ kind: "done", credits: 1000, creditHistory: sampleCreditHistory.slice(0, 1) }),
  takeBack: async () => ({ kind: "refused", refusal: "spent" }),
}
