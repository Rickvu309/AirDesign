export const explain: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  "business-model-canvas": {
    heading: "Campus operators pay for on-site bike servicing",
    customers: "Campus operators",
    revenue: "",
  },
  "causal-loop": { topic: "What sustains demand?" },
  "concentric-circles": {
    rings: [{ name: "Health system" }, { name: "Trust" }, { name: "Hospital" }, { name: "Ward" }],
    focus: "Ward",
  },
  "concept-map": { question: "How do flood defences work together?" },
  "decision-tree": {
    question: "Is the item faulty?",
    answers: [
      {
        answer: "Yes",
        question: "Bought within 30 days?",
        answers: [
          { answer: "Yes", outcome: "Full refund" },
          { answer: "No", outcome: "Free repair" },
        ],
      },
      { answer: "No" },
    ],
  },
  "dependency-map": { focus: "Booking service" },
  "driver-equation": {
    drivers: [
      { name: "Users", note: "2.1M a month" },
      { name: "Revenue per user", note: "$4.10, up 8%" },
    ],
    result: "Revenue",
    resultNote: "$8.6M a month",
    focus: "",
  },
  "entity-relationship": { note: "Fields shown are a selection" },
  fishbone: {
    effect: "Why did 12% of repairs miss the two-hour window?",
    categories: [
      { name: "People", causes: "Too few night engineers" },
      { name: "Parts", causes: "Vans stocked weekly\nWrong part ordered" },
      { name: "Routing", causes: "" },
    ],
    note: "",
  },
  "five-forces": {
    heading: "Rail is the strongest pressure on short UK routes",
    buyersRating: "weak",
    buyers: "Limited fare choice",
    substitutesRating: "strong",
    substitutes: "Fast city-centre trains",
    strongest: "substitutes",
    suppliers: "",
  },
  "formula-breakdown": { conditions: "Use monthly totals at one fee rate." },
  framework: {
    model: "Digital strategy: three pillars and their enablers",
    elements: [
      { name: "Digital producer", findings: "Two software exporters of scale" },
      { name: "Digital economy", findings: "" },
      { name: "Digital government", findings: "Tax filing online since 2024" },
    ],
    enabler: [{ name: "Enablers", findings: "Fibre reaches 61% of homes" }],
  },
  "goal-tree": {
    goal: "Grow revenue by 2027",
    measure: "Target €40M, now €31M",
    subgoals: [
      { goal: "Increase orders per customer", measure: "Target 4.2, now 3.6" },
      { goal: "Increase active customers" },
    ],
    joins: "times",
    balancing: "",
  },
  "history-timeline": {
    events: [
      { date: "1990s", event: "Firm founded", change: "Ten staff in one office" },
      { date: "2008-Q2", event: "Shares listed", change: "Capital raised for growth" },
      { date: "2019-03", event: "Rival bought", change: "Market share doubles" },
    ],
    today: "2026-11",
  },
  "hub-and-spoke": {
    hub: "Shared service desk",
    detail: "",
    items: [{ name: "Payroll" }, { name: "IT support", detail: "Fixes laptops in a day" }, { name: "Travel" }],
  },
  iceberg: {
    surface: "Incidents",
    symptoms: [{ name: "Three outages in May" }, { name: "Pages up 60% since March" }],
    levels: [
      { name: "Patterns", cause: "Every outage follows a Friday release" },
      { name: "Structures", cause: "Releases skip load tests to hit the sprint date" },
    ],
  },
  "issue-tree": {
    question: "Why did repeat orders fall in Q3?",
    branches: [
      {
        text: "Fewer customers came back",
        children: [
          { text: "The loyalty email stopped in July", status: "proven" },
          { text: "A rival opened two stores nearby", status: "open" },
        ],
      },
      {
        text: "Customers came back but bought less",
        children: [
          { text: "Prices rose 6% in June", status: "disproven" },
          { text: "Two best sellers were out of stock", status: "proven" },
        ],
      },
    ],
  },
  "journey-map": { scenario: "applying for a storefront grant" },
  "logic-model": { impact: [], assumptions: "", outcomes: [] },
  "maturity-ladder": {
    levels: [
      { name: "Initial", description: "Work depends on a few people", next: "write each process down" },
      { name: "Managed", description: "Teams follow written processes", next: "measure every process monthly" },
      { name: "Measured", description: "", next: "" },
    ],
    current: "Managed",
    target: "",
  },
  "participant-flow": { heading: "The trial analysed 104 participants" },
  pipeline: { focus: "", split: [], from: "", to: "", workload: "", parallelWorkload: "" },
  "process-flow": {
    steps: [
      { name: "Take the order", how: "One queue for every channel" },
      { name: "Pick and pack", how: "Warehouse team, within two hours" },
      { name: "Check the parcel", how: "Weight and label scan" },
      { name: "Hand to carrier", how: "Two carriers, one pickup a day" },
      { name: "Deliver", how: "Next day for 94% of parcels" },
    ],
    focus: "Check the parcel",
  },
  pyramid: {
    tiers: [
      { name: "Elimination", caption: "Remove the hazard from the site" },
      { name: "Engineering controls", caption: "" },
      { name: "Protective equipment", caption: "Masks, gloves and harnesses" },
    ],
    order: "Effectiveness rises to the top",
  },
  "sequence-diagram": { subtitle: "Card payment for a building permit" },
  "stage-gate": {
    stages: [
      { name: "Plan", activities: "Agree the scope" },
      { name: "Build", activities: "" },
      { name: "Run", activities: "Serve the first users" },
    ],
    gates: [
      { name: "Funding approval", criteria: "" },
      { name: "Launch approval", criteria: "Go when the safety review passes" },
    ],
    current: "Run",
  },
  "stakeholder-map": {
    topic: "Closing the night ward at St Anne's",
    stakeholders: [
      { name: "Ward nurses", group: "Staff", stance: "against", influence: "medium" },
      { name: "Trust board", group: "Leaders", stance: "for", influence: "high" },
      { name: "Patient forum", group: "Public", stance: "unknown" },
    ],
    links: [{ from: "Ward nurses", to: "Trust board", says: "Petition" }],
  },
  "swimlane-flow": {
    lanes: ["Patient", "Clinic"],
    steps: [
      { lane: "Patient", step: "Books a visit" },
      { lane: "Clinic", step: "Sees the patient" },
      { lane: "Patient", step: "Pays the bill" },
    ],
  },
  "system-context": { description: "Manages renewals" },
  "value-chain": {
    stages: [
      { name: "Mining", detail: "Dig the ore", value: "8% of the price" },
      { name: "Smelting", detail: "", value: "" },
      { name: "Selling", detail: "Ship the metal\nInvoice buyers", value: "70% of the price" },
    ],
    support: "",
    focus: "Smelting",
  },
  venn: {
    sets: [{ name: "Need it" }, { name: "Do it well" }, { name: "Rivals weak" }],
    zones: [{ in: "Need it + Do it well + Rivals weak", says: "Sweet spot" }],
  },
  "worked-example": { check: "Both sides equal 20." },
}
