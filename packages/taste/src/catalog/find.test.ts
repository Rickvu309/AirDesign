import { describe, expect, it } from "vitest"

import findWords from "./find-words.json" with { type: "json" }
import { findIndex, findUnits, wordsOf } from "./find.js"

type Asked = readonly [query: string, kind: string, name: string]

const tuned: readonly Asked[] = [
  ["funnel with stages", "block", "funnel"],
  ["compare two options side by side", "block", "comparison"],
  ["show a trend over five years", "block", "line"],
  ["who reports to whom", "block", "org-chart"],
  ["conversion drop-off from visitors to paying customers", "block", "funnel"],
  ["bridge from last year's profit to this year's", "block", "waterfall"],
  ["each competitor's share of the market", "block", "pie"],
  ["rank countries by revenue", "block", "bar"],
  ["monthly revenue for the last twelve months", "block", "column"],
  ["what ships in each quarter", "block", "roadmap"],
  ["project schedule with start and end dates for each task", "block", "gantt"],
  ["the team's photos with names and roles", "block", "team-grid"],
  ["a testimonial from one customer", "block", "customer-quote"],
  ["logos of our customers", "block", "logo-wall"],
  ["strengths weaknesses opportunities threats", "block", "swot"],
  ["root causes of a quality problem", "block", "fishbone"],
  ["prioritise risks by likelihood and impact", "block", "risk-matrix"],
  ["sort ideas into four quadrants by two criteria", "block", "two-by-two"],
  ["pricing plans for buyers to pick from", "block", "tiers"],
  ["today's meeting agenda", "block", "agenda"],
  ["a big headline number against its target", "block", "kpi"],
  ["several metrics at a glance", "block", "kpi-dashboard"],
  ["a few numbered steps explaining how the product works", "block", "how-it-works"],
  ["a procedure with yes or no decisions", "block", "flowchart"],
  ["which team does each step of the process", "block", "swimlane-flow"],
  ["login token flow between identity provider and app", "block", "auth-flow"],
  ["messages between services in time order", "block", "sequence-diagram"],
  ["key dates in the company's history", "block", "history-timeline"],
  ["upcoming milestones on one track", "block", "milestones"],
  ["actions with an owner for each", "block", "plan-table"],
  ["first 90 days in the new role", "block", "30-60-90"],
  ["priorities for now, next and later", "block", "now-next-later"],
  ["which products have which features", "block", "feature-matrix"],
  ["do two measures move together", "block", "scatter"],
  ["how values are spread", "block", "histogram"],
  ["survey answers from disagree to agree", "block", "diverging-bar"],
  ["retention by signup month", "block", "cohort-table"],
  ["budget for each quarter", "block", "budget-table"],
  ["how we will spend the money we raise", "block", "use-of-funds"],
  ["ask investors for the funding", "block", "the-ask"],
  ["many short quotes from users saying the same thing", "block", "quote-wall"],
  ["product screenshot with callouts", "block", "screenshot"],
  ["the app's screens on a phone", "block", "device-showcase"],
  ["map of our office locations", "block", "location-map"],
  ["the problem and our solution", "block", "problem-and-solution"],
  ["key takeaways of this section", "block", "takeaways"],
  ["glossary of terms", "block", "glossary"],
  ["list of the sources we cite", "block", "references"],
  ["legal notice", "block", "disclaimer"],
  ["before and after photos", "block", "before-and-after"],
  ["correct common misconceptions", "block", "myth-and-fact"],
  ["dos and don'ts", "block", "do-and-dont"],
  ["weigh the pros and cons of one choice", "block", "pros-and-cons"],
  ["score vendors on weighted criteria", "block", "weighted-scoring"],
  ["recommend one option out of several", "block", "options-table"],
  ["sales pipeline from lead to closed deal", "block", "funnel"],
  ["current value next to its history", "block", "kpi-with-trend"],
  ["how far along each goal is", "block", "progress-bars"],
  ["work items in to do, doing and done", "block", "kanban"],
  ["a/b test results", "block", "test-result"],
  ["forecast with a range of uncertainty", "block", "fan-chart"],
  ["what two or three groups have in common", "block", "venn"],
  ["hierarchy of levels narrowing to the top", "block", "pyramid"],
  ["where customers get frustrated in their journey", "block", "journey-map"],
  ["stakeholders and their influence", "block", "stakeholder-map"],
  ["one bold message on its own slide", "block", "statement"],
  ["a typical user's needs and goals", "block", "persona"],
  ["a short code example", "block", "code-block"],
  ["API request and the response it returns", "block", "api-example"],
  ["who approves and who is consulted on each task", "block", "owners-table"],
  ["current versus target architecture", "block", "migration-current-target"],
  ["monthly calendar of events", "block", "calendar"],
  ["capability levels from basic to advanced", "block", "maturity-ladder"],
  ["database tables and how they relate", "block", "entity-relationship"],
  ["job queue with workers and retries", "block", "queue-workers"],
  ["AI agent with tools and memory", "block", "agent-architecture"],
  ["retrieval augmented generation", "block", "rag-pipeline"],
  ["kubernetes cluster with pods and nodes", "block", "kubernetes-cluster"],
  ["cover page with the client's logo", "piece", "kit/logo-cover"],
  ["a row of partner logos along the foot of the slide", "piece", "kit/logo-strip"],
  ["a dashed box around services in one cloud region", "piece", "kit/cloud-zone"],
  ["a dark style for a keynote on a big screen", "style", "midnight"],
  ["style for a board update on finance and strategy", "style", "consulting"],
  ["how long should a slide title be", "guide", "title-length"],
  ["make the chart's axis start at zero", "guide", "zero-baseline"],
]

const unseen: readonly Asked[] = [
  ["how much each input moves the result", "block", "tornado"],
  ["revenue split by product line over the years", "block", "stacked-column"],
  ["progress of a randomised trial from screening to analysis", "block", "participant-flow"],
  ["countries coloured by growth rate", "block", "value-map"],
  ["the questions people will ask us, answered", "block", "questions-and-answers"],
  ["team members to contact at the end", "block", "contact"],
  ["reinforcing feedback loops", "block", "causal-loop"],
  ["the price of a stock each day", "block", "candlestick"],
  ["a league table showing who moved up", "block", "ranking-table"],
  ["show which classes the model confuses", "block", "confusion-matrix"],
  ["lessons and how long each activity lasts", "block", "lesson-plan"],
  ["the services in a product owned by each team", "block", "microservices-map"],
  ["a numbered walkthrough of solving one problem", "block", "worked-example"],
  ["options placed on a scale between two extremes", "block", "spectrum"],
  ["three equal facts in a row", "block", "stat-strip"],
  ["what interviews told us", "block", "themes"],
  ["clinical scans with lettered views", "block", "medical-image-panel"],
  ["one picture covering the whole slide with a headline", "block", "hero-picture"],
  ["which cloud tenants share resources", "block", "tenancy-model"],
  ["an equation broken into its parts", "block", "formula-breakdown"],
]

function placed(asked: readonly Asked[]) {
  const at = asked.map(([query, kind, name]) =>
    findUnits(query)
      .slice(0, 3)
      .findIndex((unit) => unit.kind === kind && unit.name === name),
  )
  return { first: at.filter((each) => each === 0).length, topThree: at.filter((each) => each >= 0).length }
}

describe("find's index", () => {
  it("answers the asked unit first for most plain-language asks it was tuned on", () => {
    const { first, topThree } = placed(tuned)
    expect(first).toBeGreaterThanOrEqual(74)
    expect(topThree).toBeGreaterThanOrEqual(81)
  })

  it("answers the asked unit first for most asks written after tuning", () => {
    const { first, topThree } = placed(unseen)
    expect(first).toBeGreaterThanOrEqual(17)
    expect(topThree).toBeGreaterThanOrEqual(19)
  })

  it("gives every unit a line on what it is for and words beyond its name", () => {
    const bare = findIndex()
      .units.filter(({ unit, weights }) => {
        const named = new Set(wordsOf(unit.name))
        return unit.for.trim() === "" || [...weights.keys()].every((word) => named.has(word))
      })
      .map(({ unit }) => `${unit.kind} ${unit.name}`)
    expect(bare).toEqual([])
  })

  it("fits every unit alone in a find answer", () => {
    const large = findIndex()
      .units.filter(({ unit }) => Buffer.byteLength(JSON.stringify(unit)) > 4_000)
      .map(({ unit }) => unit.name)
    expect(large).toEqual([])
  })

  it("keeps each synonym one word, pointing at words the catalog holds", () => {
    const { rarity } = findIndex()
    const dead = Object.entries(findWords.synonyms).flatMap(([word, meant]) =>
      meant.flatMap(wordsOf).some((each) => !rarity.has(each)) || wordsOf(word).join() !== word ? [word] : [],
    )
    expect(dead).toEqual([])
  })

  it("answers the same order every time", () => {
    const once = findUnits("compare two options side by side").map((unit) => unit.name)
    expect(findUnits("compare two options side by side").map((unit) => unit.name)).toEqual(once)
  })
})
