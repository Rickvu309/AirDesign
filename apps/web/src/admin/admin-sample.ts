import type {
  AdminBar,
  AdminCreditEntry,
  AdminOverview,
  AdminPeople,
  AdminPerson,
  AdminPersonView,
  AdminStorage,
  AdminReturning,
} from "@airdesign/catalog"
import { sampleFeedback } from "./admin-feedback-sample"
import type { AdminDesk } from "./admin-load"
import type { StorageSignals } from "./admin-storage"
import type { AdminService, OverviewServices, PersonServices } from "./admin-services"
import { sampleVisits } from "./admin-visits-sample"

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

function sampleBar(on: string, names: readonly string[], to = on): AdminBar {
  const who = samplePeople.people
    .filter((each) => names.some((name) => each.email === `${name}@example.com`))
    .map(({ email, name }) => ({ email, name }))
  return { from: on, to, partial: false, people: who.length, who }
}

const sampleReturning: AdminReturning = {
  weeks: [
    {
      from: "2026-12-21",
      people: 2,
      back: [1],
      who: [
        { email: "mia@example.com", name: "Mia Chen", weeks: [0] },
        { email: "leo@example.com", name: "Leo Park", weeks: [] },
      ],
    },
    {
      from: "2026-12-14",
      people: 2,
      back: [2, 1],
      who: [
        { email: "ben@example.com", name: "Ben Ito", weeks: [0, 1] },
        { email: "kai@example.com", name: "Kai Lind", weeks: [0] },
      ],
    },
  ],
  agentSplit: { connected: [{ people: 1, back: 1 }], none: [{ people: 1, back: 1 }] },
  earlier: 0,
  undated: 7,
}

const shares = (pairs: readonly (readonly [number, number])[]) => pairs.map(([back, people]) => ({ people, back }))

const sampleReturningMany: AdminReturning = {
  weeks: [
    { from: "2026-12-21", people: 6, stays: [4] },
    { from: "2026-12-14", people: 14, stays: [12, 6] },
    { from: "2026-12-07", people: 9, stays: [8, 5, 3] },
    { from: "2026-11-30", people: 21, stays: [17, 9, 8, 4] },
    { from: "2026-11-23", people: 4, stays: [3, 1, 1, 0, 1] },
    { from: "2026-11-09", people: 12, stays: [9, 4, 3, 3, 1, 1, 0] },
    { from: "2026-11-02", people: 3, stays: [2, 0, 0, 1, 0, 0, 0, 0] },
  ].map(({ from, people, stays }) => ({
    from,
    people,
    back: stays,
    who: Array.from({ length: people }, (_, person) => ({
      email: `person${String(person + 1)}@example.com`,
      name: `Person ${String(person + 1)}`,
      weeks: stays.flatMap((count, week) => (person < count ? [week] : [])),
    })),
  })),
  agentSplit: {
    connected: shares([
      [25, 26],
      [12, 20],
      [9, 17],
      [3, 8],
      [1, 6],
      [1, 6],
      [0, 1],
    ]),
    none: shares([
      [26, 37],
      [7, 29],
      [3, 23],
      [1, 11],
      [0, 9],
      [0, 9],
      [0, 2],
    ]),
  },
  earlier: 18,
  undated: 7,
}

export const sampleOverview: AdminOverview = {
  at: "2026-12-23T03:34:00Z",
  people: 11,
  decks: 27,
  connected: 5,
  agents: ["Claude", "Claude Code", "Codex"],
  period: {
    days: 7,
    from: "2026-12-17T00:00:00Z",
    before: { from: "2026-12-10T00:00:00Z", to: "2026-12-16T03:34:00Z" },
  },
  figures: {
    signedUp: { value: 2, before: 1, people: 1, line: [0, 0, 0, 0, 1, 1, 0] },
    active: { value: 4, before: 4, people: 4, line: [1, 0, 0, 0, 2, 3, 1] },
    madeDecks: { value: 5, before: 8, people: 2, line: [1, 0, 0, 0, 1, 3, 0] },
    connected: { value: 1, before: null, people: 0, line: [0, 0, 1, 0, 0, 0, 0] },
    airaCost: {
      value: 2_140_000_000,
      before: 1_620_000_000,
      people: 3,
      line: [310_000_000, 0, 0, 0, 420_000_000, 1_290_000_000, 120_000_000],
    },
  },
  airaCostWithTeam: 9_870_000_000,
  bars: [
    sampleBar("2026-12-17", ["sam"]),
    sampleBar("2026-12-18", []),
    sampleBar("2026-12-19", []),
    sampleBar("2026-12-20", []),
    sampleBar("2026-12-21", ["ana", "leo"]),
    sampleBar("2026-12-22", ["ana", "leo", "mia"]),
    { ...sampleBar("2026-12-23", ["ana"]), partial: true },
  ],
  funnel: { signedUp: 2, madeDeck: 1, usedAira: 1, connected: 0, undated: 0 },
  returning: sampleReturning,
  hideTeam: true,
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
  openFeedback: 3,
  feedback: sampleFeedback.open.items,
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
    data: {
      exports: 6,
      formats: [
        { format: "pdf", count: 4 },
        { format: "pptx", count: 2 },
      ],
      toolCalls: 412,
      topTool: { name: "airdesign_execute", share: 0.61 },
    },
  }),
  visits: served({ state: "live", link: "https://posthog.example.com/web", data: sampleVisits }),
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
  links: new Map(["9", "12", "14"].map((id) => [`ad-${id}`, `https://linear.example.com/issue/AD-${id}`])),
}

export const sampleServicesOff: OverviewServices = {
  ...sampleServices,
  sentry: served({ state: "off", settings: ["SENTRY_READ_TOKEN", "SENTRY_ORG"] }),
  posthog: served({ state: "off", settings: ["POSTHOG_READ_KEY", "POSTHOG_PROJECT_ID"] }),
  visits: served({ state: "off", settings: ["POSTHOG_READ_KEY", "POSTHOG_PROJECT_ID"] }),
  github: served({ state: "off", settings: ["GITHUB_REPO"] }),
  intercom: served({ state: "off", settings: ["INTERCOM_ACCESS_TOKEN"] }),
}

export const sampleServicesUnreachable: OverviewServices = {
  ...sampleServices,
  sentry: served({ state: "unreachable", reason: "refused", worked: "2026-12-23T01:10:00Z" }),
  posthog: served({ state: "unreachable", reason: "slow", worked: "2026-12-23T01:10:00Z" }),
  visits: served({ state: "unreachable", reason: "slow", worked: "2026-12-23T01:10:00Z" }),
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
  visits: waiting,
  github: waiting,
  intercom: waiting,
  links: new Map(),
}

export const sampleServicesEmpty: OverviewServices = {
  sentry: served({ state: "live", data: { unresolved: 0, issues: [] } }),
  posthog: served({ state: "live", data: { exports: 0, formats: [], toolCalls: 0, topTool: null } }),
  visits: served({ state: "live", data: { total: 0, sites: [], pages: [] } }),
  github: served({ state: "live", data: { deploy: null, checks: null } }),
  intercom: served({ state: "live", data: { open: 0, conversations: [] } }),
  links: new Map(),
}

const quietFigure = { value: 0, before: null, people: 0, line: [0, 0, 0, 0, 0, 0, 0] }

export const sampleOverviewEmpty: AdminOverview = {
  ...sampleOverview,
  people: 0,
  decks: 0,
  connected: 0,
  agents: [],
  figures: {
    signedUp: quietFigure,
    active: quietFigure,
    madeDecks: quietFigure,
    connected: quietFigure,
    airaCost: quietFigure,
  },
  airaCostWithTeam: 0,
  bars: sampleOverview.bars.map((bar) => ({ ...bar, people: 0, who: [] })),
  funnel: { signedUp: 0, madeDeck: 0, usedAira: 0, connected: 0, undated: 0 },
  returning: { weeks: [], agentSplit: { connected: [], none: [] }, earlier: 0, undated: 0 },
  hideTeam: true,
  hidden: 0,
  needsYou: { total: 0, people: [] },
  openFeedback: 0,
  feedback: [],
}

const monthDays = [0, 1, 0, 2, 3, 1, 0, 0, 2, 4, 3, 2, 0, 1, 2, 5, 4, 3, 0, 0, 2, 3, 6, 4, 1, 0, 0, 2, 3, 1]
const sampleNames = ["ana", "ben", "leo", "mia", "sam", "noname"]
const everyDay = (from: string, at: number) => new Date(Date.parse(from) + at * 86_400_000).toISOString().slice(0, 10)

export const sampleOverviewMonth: AdminOverview = {
  ...sampleOverview,
  people: 128,
  decks: 310,
  connected: 41,
  airaCostWithTeam: 61_200_000_000,
  period: {
    days: 30,
    from: "2026-11-24T00:00:00Z",
    before: { from: "2026-10-25T00:00:00Z", to: "2026-11-23T03:34:00Z" },
  },
  figures: {
    signedUp: { value: 34, before: 21, people: 21, line: monthDays },
    active: { value: 26, before: 31, people: 26, line: monthDays },
    madeDecks: { value: 88, before: 88, people: 24, line: monthDays.map((each) => each * 2) },
    connected: { value: 12, before: 9, people: 9, line: monthDays.map((each) => Math.floor(each / 2)) },
    airaCost: { value: 48_300_000_000, before: 44_100_000_000, people: 18, line: monthDays },
  },
  bars: monthDays.map((count, at) => ({
    ...sampleBar(everyDay("2026-11-24", at), sampleNames.slice(0, count)),
    partial: at === 29,
  })),
  returning: sampleReturningMany,
  funnel: { signedUp: 34, madeDeck: 25, usedAira: 19, connected: 11, undated: 0 },
}

export const sampleOverviewQuarter: AdminOverview = {
  ...sampleOverview,
  period: {
    days: 90,
    from: "2026-09-25T00:00:00Z",
    before: { from: "2026-06-27T00:00:00Z", to: "2026-09-24T03:34:00Z" },
  },
  figures: {
    ...sampleOverviewEmpty.figures,
    signedUp: { value: 4, before: null, people: 0, line: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 2, 1] },
    active: { value: 9, before: null, people: 0, line: [0, 0, 0, 0, 0, 0, 1, 0, 1, 5, 2, 3, 4] },
    madeDecks: { value: 27, before: null, people: 0, line: [0, 0, 0, 0, 0, 0, 1, 0, 2, 9, 2, 8, 5] },
  },
  bars: [0, 0, 0, 0, 0, 0, 1, 0, 1, 5, 2, 3, 4].map((count, at) => {
    const from = everyDay("2026-09-24", at * 7)
    return {
      ...sampleBar(at === 0 ? "2026-09-25" : from, sampleNames.slice(0, count), everyDay(from, 6)),
      partial: at === 12,
    }
  }),
  funnel: { signedUp: 4, madeDeck: 3, usedAira: 2, connected: 1, undated: 7 },
}

export const samplePerson: AdminPersonView = {
  person: samplePeople.people[1]!,
  credits: 0,
  creditHistory: [],
  waiting: [
    { list: "pro", joined: "2026-12-12T08:00:00Z" },
    { list: "credits", joined: "2026-12-19T03:20:00Z" },
  ],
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
  waiting: [],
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

const table = (schema: string, name: string, rows: number, bytes: number) => ({
  name: `${schema}.${name}`,
  rows,
  bytes,
})

export const sampleStorage: AdminStorage = {
  at: "2026-12-23T03:34:00Z",
  took: 840,
  database: 349_000_000,
  tables: [
    table("deck", "doom_edit", 13_940, 243_000_000),
    table("deck", "doom_node", 48_210, 61_400_000),
    table("deck", "template", 64, 14_200_000),
    table("session", "aira_turn", 1_004, 6_100_000),
    table("deck", "doom", 212, 3_300_000),
    table("session", "caller_log", 9_120, 2_800_000),
    table("deck", "media", 381, 420_000),
    table("session", "oauth_token", 940, 390_000),
    table("session", "account", 15, 98_000),
    table("session", "oauth_client", 122, 90_000),
    table("session", "feedback", 20, 81_000),
    table("deck", "deck_share", 44, 64_000),
    table("session", "credits", 15, 32_000),
  ],
  history: { rows: 13_940, bytes: 236_000_000, past: { rows: 9_870, bytes: 182_000_000 } },
  pictures: { layers: { rows: 31, bytes: 18_200_000 }, history: { rows: 402, bytes: 151_000_000 } },
  originals: { files: 381, bytes: 149_000_000, unused: { files: 46, bytes: 12_600_000 } },
  people: [
    { email: "kai@example.com", name: "Kai Lind", team: true, bytes: 188_000_000 },
    { email: "ana@example.com", name: "Ana Ruiz", team: false, bytes: 96_400_000 },
    { email: "sam@example.com", name: "Sam Okafor", team: false, bytes: 41_700_000 },
    { email: "ben@example.com", name: "Ben Ito", team: false, bytes: 22_900_000 },
    { email: "mia@example.com", name: "Mia Chen", team: false, bytes: 4_100_000 },
    { email: "noname@example.com", name: "", team: false, bytes: 37_000 },
  ],
}

const sampleReadings = [98, 104, 111, 119, 131, 146, 168, 205, 241, 268, 297, 318, 336].map((database, at) => ({
  at: new Date(Date.UTC(2026, 11, 10 + at, 9)).toISOString(),
  database: database * 1_000_000,
  edits: Math.round((database - 82) * 920_000),
  layers: 52_000_000,
  originals: 120_000_000 + at * 2_000_000,
}))

export const sampleStorageSignals: StorageSignals = served({
  state: "live",
  link: "https://posthog.example.com/project/1",
  data: {
    at: "2026-12-23T03:34:00Z",
    readings: sampleReadings,
    events: {
      days: 30,
      total: 54_210,
      free: 2_000_000,
      names: [
        { name: "thread_delay", count: 19_335 },
        { name: "$mcp_tools_list", count: 13_871 },
        { name: "mcp_tool_called", count: 9_123 },
        { name: "$mcp_tool_call", count: 4_481 },
        { name: "$mcp_resources_list", count: 3_233 },
        { name: "$mcp_initialize", count: 1_429 },
      ],
    },
  },
})

export const sampleStorageSignalsFirst: StorageSignals = served({
  state: "live",
  data: { at: "2026-12-23T03:34:00Z", readings: [], events: { days: 30, total: 0, free: 2_000_000, names: [] } },
})

export const sampleDesk: AdminDesk = {
  handleFeedback: async ({ handled }) => ({
    ok: true,
    handled: handled ? { at: "2026-12-23T03:40:00Z", by: "kai@example.com" } : null,
  }),
  once: () => "sample",
  addCredits: async () => ({ kind: "done", credits: 1000, creditHistory: sampleCreditHistory.slice(0, 1) }),
  takeBack: async () => ({ kind: "refused", refusal: "spent" }),
}
