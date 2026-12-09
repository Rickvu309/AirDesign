export const slideJobDescriptions = {
  title: "Open the deck or introduce a new section.",
  agenda: "Tell readers what they will cover.",
  recommendation: "Make a case for a decision or say what should happen next.",
  "key-number": "Put a headline figure and its benchmark in view.",
  comparison: "Set alternatives, groups or benchmarks side by side.",
  trend: "Show how a measure changes over time.",
  breakdown: "Explain what makes up a whole, drives a result or sits behind a claim.",
  process: "Explain how a workflow, system or technique works.",
  timeline: "Show when events happen, work ships or a decision is due.",
  quote: "Let a person speak in their own words.",
  team: "Introduce people or show their responsibilities and relationships.",
  showcase: "Show a product, place, work sample or result.",
}

export type SlideJob = keyof typeof slideJobDescriptions

const jobs = Object.keys(slideJobDescriptions).filter(isSlideJob)

export const jobEvidence = {
  title: ["One opening claim or question", "A problem and a proposed solution", "A lead image and a short headline"],
  agenda: [
    "Meeting topics, timing or questions",
    "Learning outcomes and planned activities",
    "Items to cover with completion status",
  ],
  recommendation: [
    "A proposed decision and its reasons",
    "A funding request, costs or expected returns",
    "A shortlist with comparable criteria",
    "Actions, owners or scope priorities",
    "Success measures or hypotheses under test",
    "Findings and what they mean",
    "Risks, impact and mitigation owners",
    "Assumptions or a caveat that qualifies the decision",
  ],
  "key-number": [
    "One figure and its benchmark or limits",
    "The figure a title claims, beside its exhibit",
    "Several headline figures or status measures",
    "A latest value and earlier readings",
    "A share or count out of a whole",
    "A figure and a photo of its subject",
  ],
  comparison: [
    "One measure for named groups",
    "Two readings for each group",
    "Estimates with uncertainty or distributions",
    "Alternatives with comparable criteria",
    "Options or tradeoffs explained in words",
    "Two or three measures that position each item",
    "One value for each time period",
    "Photos or accounts of one subject at two times",
    "Survey responses or category counts for two groups",
    "Costs, returns or outcomes under different assumptions",
    "Levels of an offer or positions on one scale",
    "Paired examples of behaviour or beliefs to correct",
    "Membership shared by two or three groups",
    "Tenants and the resources they share or own at each tier",
    "Current and target architecture with stable part IDs and change marks",
    "Named risks with likelihood and impact",
    "Rates or shares by region",
    "Predicted and actual class counts",
  ],
  trend: [
    "One or more measures across many periods",
    "Volumes, their parts or a related rate over time",
    "Two checkpoints or ranks over time",
    "Daily observations with weekday or seasonal patterns",
    "Process readings and control limits",
    "A forecast and its uncertainty",
    "Cohort retention or time until an event",
    "Opening, high, low and closing prices",
  ],
  breakdown: [
    "One total divided into categories or units",
    "Several totals split into the same parts",
    "Two totals and the changes between them",
    "Exact figures, budgets or capacity by period",
    "A result and its measured or possible drivers",
    "Volumes that drop off or move between stages",
    "Parent goals, hypotheses or connected concepts",
    "Categorised findings or parallel points",
    "A model and facts for each of its parts",
    "Nested, stacked or ranked levels",
    "A distribution, crossed categories or cohort retention",
  ],
  process: [
    "Steps in order or repeated in a loop",
    "Roles and handoffs in a workflow or experience",
    "Branches, choices or approvals between steps",
    "Work items and their current status",
    "Stage counts, drop-off or flows between stages",
    "Components and the calls between them",
    "Named datasets and the jobs that transform them by stage",
    "An AI system's agents, models, tools and retrieval",
    "A model's versions from training data to serving and retraining",
    "Device fleets feeding an edge gateway before the cloud",
    "Stream partitions or a work queue and the workers that read them",
    "One versioned release through its test gates and environments",
    "A workload moved through a migration tool to its cloud target and cutover",
    "Event types on broker topics and the subscriptions that fan them out",
    "Logs, metrics and traces through collectors to backends, dashboards and alerts",
    "A system and the people or systems outside it",
    "Messages or one traced scenario in time order",
    "Data entities, how their records relate or how they are partitioned",
    "Security threats where data crosses a trust boundary",
    "Zones ranked by trust and the control at each boundary",
    "Code classes and how they relate",
    "Git branches, merges and release tags",
    "One object's states and the events that change them",
    "Dependencies or feedback between factors",
    "Programme inputs, activities and outcomes or levels of capability",
    "An example of a method, code, API exchange or shortcut",
    "Terms to introduce or a question that checks understanding",
  ],
  timeline: [
    "Key dates, decisions or past events",
    "Dated tasks, parallel work and dependencies",
    "Phases, approvals or progress through a plan",
    "Near-term actions or relative horizons",
    "Events or observations by day",
    "Launch phases by region",
  ],
  quote: [
    "One voice or corroborating remarks",
    "A conversation in speaking order",
    "Exact words from documents or press coverage",
  ],
  team: [
    "Names, photos and roles",
    "Reporting lines, owners or handoffs",
    "Stakeholder influence or a representative user's needs",
    "Staffing demand and capacity by period",
  ],
  showcase: [
    "Past work with measured results",
    "Photos or screens of the real thing",
    "Products or features with names and short descriptions",
    "A clip or a sequence of scenes",
    "Places on a map",
    "Customer, partner or investor logos",
    "Code, an API exchange or command output",
    "Scientific or clinical images with comparable views",
    "A source passage, citations or a required notice",
  ],
} as const satisfies Record<SlideJob, readonly string[]>

export type Evidence = (typeof jobEvidence)[SlideJob][number]

export type JobEvidence = readonly [Evidence, ...Evidence[]]

export function isSlideJob(name: string): name is SlideJob {
  return Object.hasOwn(slideJobDescriptions, name)
}

export function jobsOf(evidence: readonly Evidence[]): readonly SlideJob[] {
  return jobs.filter((job) => jobEvidence[job].some((each) => evidence.includes(each)))
}

export function jobMap(): string {
  return jobs.map((job) => `- \`kit/jobs/${job}\`. ${slideJobDescriptions[job]}`).join("\n")
}
