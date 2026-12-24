import type { AdminAira } from "@airdesign/catalog"

const cent = 10_000_000
const first = Date.UTC(2026, 10, 24)
const sonnet = "claude-sonnet-5-6"
const older = "claude-sonnet-5-5"
const opus = "claude-opus-5-5"
const cents: readonly (readonly [model: string | null, cents: number])[][] = [
  [[null, 34]],
  [[null, 61]],
  [],
  [],
  [[null, 22]],
  [[null, 48]],
  [[older, 90]],
  [[older, 132]],
  [[older, 71]],
  [],
  [[older, 12]],
  [[older, 55]],
  [[older, 104]],
  [[older, 38]],
  [],
  [[older, 66]],
  [[older, 83]],
  [[older, 149]],
  [
    [older, 58],
    [opus, 96],
  ],
  [[opus, 41]],
  [],
  [
    [older, 77],
    [opus, 120],
  ],
  [
    [older, 30],
    [opus, 164],
  ],
  [[opus, 88]],
  [
    [sonnet, 52],
    [opus, 35],
  ],
  [[sonnet, 97]],
  [],
  [[sonnet, 43]],
  [
    [sonnet, 126],
    [opus, 60],
  ],
  [[sonnet, 31]],
]
const daily = cents.map((costs, at) => ({
  day: new Date(first + at * 86_400_000).toISOString().slice(0, 10),
  costs: costs.map(([model, cost]) => ({ model, cost: cost * cent })),
}))
const costOf = (model: string | null) =>
  daily.flatMap((each) => each.costs).reduce((sum, each) => (each.model === model ? sum + each.cost : sum), 0)
const shown = [sonnet, older, opus, null].reduce((sum, model) => sum + costOf(model), 0)

export const sampleAira: AdminAira = {
  at: "2026-12-23T03:34:00Z",
  days: 30,
  from: "2026-11-24",
  to: "2026-12-23",
  cost: { shown, team: 2_321 * cent },
  turns: { finished: 226, failed: 5, stopped: 3, open: 1 },
  speed: { typical: 3_900, slow: 28_200 },
  people: { used: 6, reachedAllowance: 1, allowance: 400 * cent },
  month: { month: "2026-12", shown: 1_828 * cent, team: 2_321 * cent, estimate: 2_558 * cent },
  models: [
    {
      model: older,
      cost: costOf(older),
      finished: 121,
      failed: 4,
      stopped: 2,
      open: 0,
      speed: { typical: 3_700, slow: 17_005 },
    },
    {
      model: opus,
      cost: costOf(opus),
      finished: 48,
      failed: 1,
      stopped: 1,
      open: 0,
      speed: { typical: 5_954, slow: 43_155 },
    },
    {
      model: sonnet,
      cost: costOf(sonnet),
      finished: 37,
      failed: 0,
      stopped: 0,
      open: 1,
      speed: { typical: 3_978, slow: 28_212 },
    },
    {
      model: null,
      cost: costOf(null),
      finished: 20,
      failed: 0,
      stopped: 0,
      open: 0,
      speed: { typical: 4_100, slow: 19_300 },
    },
  ],
  daily,
  costliest: [
    { email: "ana@example.com", name: "Ana Ruiz", cost: 861, finished: 71, failed: 3, stopped: 1, open: 0 },
    { email: "sam@example.com", name: "Sam Okafor", cost: 561, finished: 61, failed: 0, stopped: 2, open: 0 },
    { email: "mia@example.com", name: "Mia Chen", cost: 380, finished: 29, failed: 1, stopped: 0, open: 1 },
    { email: "ben@example.com", name: "Ben Ito", cost: 201, finished: 49, failed: 1, stopped: 0, open: 0 },
    { email: "leo@example.com", name: "Leo Park", cost: 62, finished: 12, failed: 0, stopped: 0, open: 0 },
    { email: "noname@example.com", name: "", cost: 18, finished: 4, failed: 0, stopped: 0, open: 0 },
  ].map((person) => ({ ...person, cost: person.cost * cent, team: false })),
  hidden: 4,
}

export const sampleAiraEmpty: AdminAira = {
  ...sampleAira,
  cost: { shown: 0, team: 0 },
  turns: { finished: 0, failed: 0, stopped: 0, open: 0 },
  speed: null,
  people: { used: 0, reachedAllowance: 0, allowance: 400 * cent },
  month: { month: "2026-12", shown: 0, team: 0, estimate: null },
  models: [],
  daily: sampleAira.daily.map((each) => ({ ...each, costs: [] })),
  costliest: [],
}
