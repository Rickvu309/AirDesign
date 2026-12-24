export const daydreamCopy = {
  note: "Just Aira daydreaming. The real thing uses your own numbers.",
  dreaming: "Aira is daydreaming",
  agent: "Aira",
  pointOf: (size: number) => `Set in ${String(size)} point`,
  twoWays: "One word, two ways to read it",
} as const

export type SaidWord = {
  readonly lower: string
  readonly upper: string
  readonly many: boolean
  readonly percent: string | undefined
  readonly money: string | undefined
}

type Heads = (said: SaidWord) => readonly string[]

export const daydreamHeads = {
  type: () => [],
  number: () => [],
  question: () => [],
  thanks: () => [],
  bars: ({ upper, lower, percent }) => [
    `${upper}: up ${percent ?? "38%"} on last year`,
    `Eight quarters of ${lower}, each better than the last`,
  ],
  curve: ({ upper }) => [`${upper}: flat for a year, then one small fix`, `${upper} came from one step, not ten`],
  seats: ({ upper, lower }) => [`Meet the ${lower} behind the numbers`, `${upper}: small, senior and already here`],
  map: ({ upper }) => ["Live in 31 countries, two more by spring", `${upper}: six cities carry most of it`],
  timeline: ({ upper }) => [`${upper}: four gates, then 14 May`, "Everything points at 14 May"],
  tiers: ({ upper }) => ["Three plans, one obvious choice", `${upper}: charge for the team, not the seat`],
  hundred: ({ lower, many }) => [
    many ? `87 of every hundred ${lower} would buy again` : "87 of every hundred would buy again",
    "Thirteen people told us exactly what to fix",
  ],
  org: ({ upper }) => ["Three hires now save nine months later", `${upper}: three seats, already budgeted`],
  radial: ({ lower }) => [
    `The ${/^(year|month|season|calendar)/.test(lower) ? lower : "year"}, one honest month at a time`,
    "November carried the whole year",
  ],
  heat: ({ lower }) => [
    `The ${/^(quarter|week)$/.test(lower) ? lower : "quarter"} was won in the last two weeks`,
    "Thirteen weeks, two that mattered",
  ],
  gantt: ({ lower }) => [`The ${lower}: five streams, one critical path`, "Build is the only date that can hurt us"],
  matrix: ({ upper }) => ["Everyone fights over cheap. We took easy.", `${upper}: four of them, one empty corner`],
  iceberg: ({ lower, many }) => [
    `Most of the ${lower} ${many ? "sit" : "sits"} below the line`,
    "What we can see is the small part",
  ],
  layers: ({ upper }) => [
    `${upper}: one calm surface, the work is underneath`,
    "Simple on top. That is the whole trick.",
  ],
  sprout: () => ["Plant it now, harvest in three years", "Everything big here started this small"],
  donut: ({ money }) => [`${money ?? "$3m"}, spent where it compounds`, "Nearly half goes straight into product"],
  funnel: ({ upper }) => ["We lose three in four at step two", `${upper}: fix one step, double the rest`],
  clock: ({ upper }) => [`${upper}: eighteen minutes back, every hour`, "The best hour is the one nobody booked"],
  network: ({ upper }) => ["Every signal ends up in one place", `${upper}: eight sources, one answer`],
  podium: ({ upper }) => [
    "We came first, and it was not close",
    /^(beat|win)/i.test(upper) ? `${upper} the plan, then last year too` : "First place, with room to spare",
  ],
  list: ({ lower }) => [`The ${lower}: three things, then lunch`, "Twenty minutes, four stops"],
  table: ({ lower }) => ["Three decisions, and we need them today", `The ${lower}: three cards on the table`],
  kpis: ({ lower, many }) => [
    `Six ${many ? lower : "numbers"}, and only one needs a talk`,
    "Everything green except the one we chose",
  ],
  pizza: () => ["The only honest pie chart", "One slice is profit. It is the last one."],
  coffee: () => ["Output peaks at cup three", "After cup four it is only noise"],
  moon: () => ["One small step, one large valuation", "Low gravity, high margins"],
  heart: ({ upper }) => [`${upper}, measured properly at last`, "Our strongest number has no unit"],
  dual: () => ["More naps, more revenue", "Correlation, causation, cat"],
} as const satisfies Record<string, Heads>

export const daydreamPlaceHeads = (place: string) => [
  `${place} is next: three cities by June`,
  `${place} first, the neighbours after`,
]

export const daydreamCounts = {
  half: "more than half, and still climbing",
  share: "and it moved the whole year",
  money: "in the bank by the end of June",
  few: "things worth remembering",
  many: "and counting, since January",
} as const

export const daydreamAnswers = {
  why: "Because the old way costs us a day a week.",
  how: "Three small moves, in this order.",
  what: "One sentence, so nobody has to ask twice.",
  who: "One owner. Not a committee.",
  when: "Before the budget closes, not after.",
  where: "Where the customers already are.",
  question: "Ask the hard one first.",
} as const
