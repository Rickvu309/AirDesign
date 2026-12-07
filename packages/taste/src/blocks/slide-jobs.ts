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

type EvidenceGroup = {
  readonly evidence: string
  readonly blocks: readonly string[]
}

export const jobEvidence: Readonly<Record<SlideJob, readonly EvidenceGroup[]>> = {
  title: [
    { evidence: "One opening claim or question", blocks: ["statement", "question"] },
    {
      evidence: "A problem and a proposed solution",
      blocks: ["problem-and-solution", "situation-complication-resolution"],
    },
    { evidence: "A lead image and a short headline", blocks: ["hero-picture"] },
  ],
  agenda: [
    { evidence: "Meeting topics, timing or questions", blocks: ["agenda", "questions-and-answers"] },
    { evidence: "Learning outcomes and planned activities", blocks: ["learning-objectives", "lesson-plan"] },
    { evidence: "Items to cover with completion status", blocks: ["checklist"] },
  ],
  recommendation: [
    {
      evidence: "A proposed decision and its reasons",
      blocks: ["recommendation", "decisions-needed", "decision-tree"],
    },
    { evidence: "A funding request, costs or expected returns", blocks: ["the-ask", "cost-benefit", "use-of-funds"] },
    {
      evidence: "A shortlist with comparable criteria",
      blocks: ["options-table", "weighted-scoring", "vendor-shortlist"],
    },
    {
      evidence: "Actions, owners or scope priorities",
      blocks: ["next-steps", "plan-table", "priority-buckets", "principles"],
    },
    { evidence: "Success measures or hypotheses under test", blocks: ["goals-and-measures", "hypothesis"] },
    {
      evidence: "Findings and what they mean",
      blocks: ["findings-and-implications", "message-with-support", "summary-box", "takeaways"],
    },
    { evidence: "Risks, impact and mitigation owners", blocks: ["risk-matrix", "risk-register"] },
    { evidence: "Assumptions or a caveat that qualifies the decision", blocks: ["assumptions", "callout-box"] },
  ],
  "key-number": [
    { evidence: "One figure and its benchmark or limits", blocks: ["kpi", "target-against-actual", "gauge"] },
    {
      evidence: "Several headline figures or status measures",
      blocks: ["stat-strip", "kpi-dashboard", "progress-bars"],
    },
    { evidence: "A latest value and earlier readings", blocks: ["kpi-with-trend"] },
    { evidence: "A share or count out of a whole", blocks: ["share-box", "waffle", "pictogram"] },
    { evidence: "A market sized from the total down to the share we can win", blocks: ["market-sizing"] },
    { evidence: "A figure and a photo of its subject", blocks: ["number-with-picture"] },
  ],
  comparison: [
    {
      evidence: "One measure for named groups",
      blocks: ["bar", "dot-plot", "ranked-list", "peer-strip", "ranking-table"],
    },
    {
      evidence: "Two readings for each group",
      blocks: ["slope", "gap-analysis", "target-against-actual", "variance-chart"],
    },
    {
      evidence: "Estimates with uncertainty or distributions",
      blocks: ["error-bar-chart", "forest-plot", "box-plot", "range-chart", "test-result"],
    },
    {
      evidence: "Alternatives with comparable criteria",
      blocks: [
        "options-table",
        "weighted-scoring",
        "benchmark-table",
        "head-to-head",
        "scorecard",
        "radar",
        "vendor-shortlist",
        "feature-matrix",
        "competitor-grid",
        "maturity-assessment",
      ],
    },
    {
      evidence: "Options or tradeoffs explained in words",
      blocks: ["comparison", "pros-and-cons"],
    },
    {
      evidence: "Two or three measures that position each item",
      blocks: ["scatter", "bubble", "positioning-map", "two-by-two"],
    },
    { evidence: "One value for each time period", blocks: ["column"] },
    { evidence: "Photos or accounts of one subject at two times", blocks: ["before-and-after", "then-and-now"] },
    { evidence: "Survey responses or category counts for two groups", blocks: ["diverging-bar", "butterfly"] },
    {
      evidence: "Costs, returns or outcomes under different assumptions",
      blocks: ["scenario-comparison", "cost-benefit", "sensitivity-table", "tornado"],
    },
    { evidence: "Fixed cost, unit cost and price across a range of volume", blocks: ["breakeven"] },
    { evidence: "Levels of an offer or positions on one scale", blocks: ["tiers", "spectrum", "trade-off-scale"] },
    { evidence: "Paired examples of behaviour or beliefs to correct", blocks: ["do-and-dont", "myth-and-fact"] },
    { evidence: "Membership shared by two or three groups", blocks: ["venn"] },
    { evidence: "Tenants and the resources they share or own at each tier", blocks: ["tenancy-model"] },
    {
      evidence: "Customer segments by share of customers and of value, with their needs",
      blocks: ["segment-profiles"],
    },
    {
      evidence: "Current and target architecture with stable part IDs and change marks",
      blocks: ["migration-current-target"],
    },
    { evidence: "Named risks with likelihood and impact", blocks: ["risk-matrix"] },
    { evidence: "Rates or shares by region", blocks: ["value-map"] },
    { evidence: "Predicted and actual class counts", blocks: ["confusion-matrix"] },
    { evidence: "Suppliers' capacity and unit cost against demand", blocks: ["cost-curve"] },
  ],
  trend: [
    {
      evidence: "One or more measures across many periods",
      blocks: ["line", "kpi-with-trend", "small-multiples", "sparkline-table"],
    },
    {
      evidence: "Volumes, their parts or a related rate over time",
      blocks: ["area", "stacked-column", "column-with-line"],
    },
    { evidence: "Two checkpoints or ranks over time", blocks: ["slope", "bump-chart"] },
    { evidence: "Daily observations with weekday or seasonal patterns", blocks: ["calendar-heat-map"] },
    { evidence: "Process readings and control limits", blocks: ["control-chart"] },
    { evidence: "A forecast and its uncertainty", blocks: ["fan-chart"] },
    { evidence: "Cohort retention or time until an event", blocks: ["cohort-table", "survival-curve"] },
    { evidence: "Opening, high, low and closing prices", blocks: ["candlestick"] },
  ],
  breakdown: [
    {
      evidence: "One total divided into categories or units",
      blocks: ["composition-bar", "share-box", "treemap", "pie", "waffle", "pictogram"],
    },
    { evidence: "Several totals split into the same parts", blocks: ["stacked-column", "mekko"] },
    { evidence: "Two totals and the changes between them", blocks: ["waterfall"] },
    {
      evidence: "Exact figures, budgets or capacity by period",
      blocks: ["table", "financial-table", "budget-table", "resource-plan", "use-of-funds"],
    },
    {
      evidence: "A result and its measured or possible drivers",
      blocks: ["driver-equation", "pareto", "cause-and-effect", "fishbone", "iceberg", "formula-breakdown"],
    },
    { evidence: "Volumes that drop off or move between stages", blocks: ["funnel", "sankey"] },
    { evidence: "Parent goals, hypotheses or connected concepts", blocks: ["goal-tree", "issue-tree", "concept-map"] },
    { evidence: "Categorised findings or parallel points", blocks: ["themes", "text-columns", "list"] },
    {
      evidence: "A model and facts for each of its parts",
      blocks: ["framework", "swot", "business-model-canvas", "five-forces"],
    },
    {
      evidence: "Nested, stacked or ranked levels",
      blocks: ["layers", "pyramid", "concentric-circles", "capability-map", "landing-zone", "rack", "reference-stack"],
    },
    {
      evidence: "A distribution, crossed categories or cohort retention",
      blocks: ["histogram", "heat-map", "cohort-table"],
    },
  ],
  process: [
    { evidence: "Steps in order or repeated in a loop", blocks: ["process-flow", "how-it-works", "cycle"] },
    {
      evidence: "Roles and handoffs in a workflow or experience",
      blocks: ["swimlane-flow", "bpmn-process", "journey-map", "pipeline", "value-chain"],
    },
    { evidence: "Branches, choices or approvals between steps", blocks: ["flowchart", "decision-tree", "stage-gate"] },
    { evidence: "Work items and their current status", blocks: ["checklist", "kanban"] },
    { evidence: "Stage counts, drop-off or flows between stages", blocks: ["funnel", "sankey", "participant-flow"] },
    {
      evidence: "Components and the calls between them",
      blocks: [
        "architecture",
        "component-view",
        "microservices-map",
        "request-path",
        "cache-pattern",
        "edge-network",
        "hybrid-connectivity",
        "high-availability",
        "multi-region-failover",
        "hub-and-spoke-network",
        "control-data-plane",
        "service-mesh",
        "subnet-plan",
        "kubernetes-cluster",
        "deployment-view",
        "hpc-cluster",
        "cell-architecture",
      ],
    },
    { evidence: "Named datasets and the jobs that transform them by stage", blocks: ["data-pipeline"] },
    {
      evidence: "An AI system's agents, models, tools and retrieval",
      blocks: ["agent-architecture", "multi-agent-system", "rag-pipeline"],
    },
    { evidence: "A model's versions from training data to serving and retraining", blocks: ["mlops-lifecycle"] },
    { evidence: "Device fleets feeding an edge gateway before the cloud", blocks: ["iot-edge"] },
    {
      evidence: "Stream partitions or a work queue and the workers that read them",
      blocks: ["streaming-pipeline", "queue-workers"],
    },
    {
      evidence: "One versioned release through its test gates and environments",
      blocks: ["ci-cd-pipeline"],
    },
    {
      evidence: "A workload moved through a migration tool to its cloud target and cutover",
      blocks: ["migration-flow"],
    },
    {
      evidence: "Event types on broker topics and the subscriptions that fan them out",
      blocks: ["event-driven"],
    },
    {
      evidence: "Logs, metrics and traces through collectors to backends, dashboards and alerts",
      blocks: ["observability-pipeline"],
    },
    {
      evidence: "A system and the people or systems outside it",
      blocks: ["system-context", "system-landscape", "container-view", "use-case", "hub-and-spoke", "context-map"],
    },
    {
      evidence: "Messages or one traced scenario in time order",
      blocks: ["sequence-diagram", "dynamic-view", "auth-flow"],
    },
    {
      evidence: "Data entities, how their records relate or how they are partitioned",
      blocks: ["entity-relationship", "data-partitioning", "data-flow", "data-mesh"],
    },
    { evidence: "Security threats where data crosses a trust boundary", blocks: ["threat-model"] },
    { evidence: "Zones ranked by trust and the control at each boundary", blocks: ["trust-zones"] },
    { evidence: "Code classes and how they relate", blocks: ["class-diagram"] },
    { evidence: "Git branches, merges and release tags", blocks: ["git-graph"] },
    { evidence: "One object's states and the events that change them", blocks: ["state-machine"] },
    { evidence: "Dependencies or feedback between factors", blocks: ["dependency-map", "causal-loop"] },
    {
      evidence: "Programme inputs, activities and outcomes or levels of capability",
      blocks: ["logic-model", "maturity-ladder"],
    },
    {
      evidence: "An example of a method, code, API exchange or shortcut",
      blocks: ["worked-example", "code-block", "api-example", "keyboard-shortcuts"],
    },
    {
      evidence: "Terms to introduce or a question that checks understanding",
      blocks: ["definition", "glossary", "quiz-question"],
    },
  ],
  timeline: [
    { evidence: "Key dates, decisions or past events", blocks: ["milestones", "timeline", "history-timeline"] },
    {
      evidence: "Dated tasks, parallel work and dependencies",
      blocks: ["roadmap", "gantt", "workstreams", "critical-path"],
    },
    { evidence: "Phases, approvals or progress through a plan", blocks: ["phases", "stage-gate", "progress-tracker"] },
    { evidence: "Near-term actions or relative horizons", blocks: ["now-next-later", "next-steps", "30-60-90"] },
    { evidence: "Events or observations by day", blocks: ["calendar", "calendar-heat-map"] },
    { evidence: "Launch phases by region", blocks: ["rollout-map"] },
  ],
  quote: [
    { evidence: "One voice or corroborating remarks", blocks: ["customer-quote", "quote-wall"] },
    { evidence: "A conversation in speaking order", blocks: ["conversation"] },
    { evidence: "Exact words from documents or press coverage", blocks: ["document-excerpt", "press-mentions"] },
  ],
  team: [
    { evidence: "Names, photos and roles", blocks: ["team-grid", "profile", "contact"] },
    {
      evidence: "Reporting lines, owners or handoffs",
      blocks: ["org-chart", "owners-table", "swimlane-flow", "shared-responsibility"],
    },
    { evidence: "Stakeholder influence or a representative user's needs", blocks: ["stakeholder-map", "persona"] },
    { evidence: "Staffing demand and capacity by period", blocks: ["resource-plan"] },
    { evidence: "Forums by cadence, with their chairs and decisions", blocks: ["operating-rhythm"] },
  ],
  showcase: [
    { evidence: "Past work with measured results", blocks: ["case-card"] },
    {
      evidence: "Photos or screens of the real thing",
      blocks: [
        "screenshot",
        "device-showcase",
        "annotated-picture",
        "picture-with-caption",
        "picture-and-text",
        "picture-grid",
        "hero-picture",
      ],
    },
    { evidence: "Products or features with names and short descriptions", blocks: ["card-grid", "icon-grid"] },
    { evidence: "A clip or a sequence of scenes", blocks: ["video", "storyboard"] },
    { evidence: "Places on a map", blocks: ["location-map", "bubble-map"] },
    { evidence: "Customer, partner or investor logos", blocks: ["logo-wall"] },
    { evidence: "Code, an API exchange or command output", blocks: ["code-block", "api-example", "terminal-output"] },
    {
      evidence: "Scientific or clinical images with comparable views",
      blocks: ["figure-panels", "medical-image-panel"],
    },
    {
      evidence: "A source passage, citations or a required notice",
      blocks: ["document-excerpt", "references", "disclaimer"],
    },
  ],
}

export const jobBlocks = Object.fromEntries(jobs.map((job) => [job, jobEvidence[job].flatMap(({ blocks }) => blocks)]))

export function isSlideJob(name: string): name is SlideJob {
  return Object.hasOwn(slideJobDescriptions, name)
}

export function jobsOf(block: string): readonly SlideJob[] {
  return jobs.filter((job) => jobBlocks[job]?.includes(block))
}

export function jobMap(): string {
  return jobs.map((job) => `- \`kit/jobs/${job}\`. ${slideJobDescriptions[job]}`).join("\n")
}
