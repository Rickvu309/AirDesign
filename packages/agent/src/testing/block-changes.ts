export const blockChanges: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  kpi: { value: "53%", label: "Operating margin", reference: "vs 48% target" },
  bar: {
    rows: [
      ["Nordics", 120],
      ["Benelux", -40],
      ["Iberia", 0],
      ["Baltics", null],
    ],
    focus: "Benelux",
    suffix: "%",
  },
  column: {
    rows: [
      ["2024", 12.5],
      ["2025", -8],
      ["2026E", 20],
    ],
    focus: "2026E",
    order: "ranked",
    title: "",
  },
  line: {
    periods: ["Jan", "Feb", "Mar", "Apr", "May", "Jun"],
    series: [
      ["Orders", [12, 14, null, 15, 18, 21]],
      ["Returns", [3, 4, 4, 5, 5, 6]],
    ],
    focus: "Returns",
    marker: "",
    suffix: "k",
  },
  area: {
    periods: ["Jan", "Feb", "Mar", "Apr", "May", "Jun"],
    series: [
      ["Retail", [12, 14, null, 15, 18, 21]],
      ["Wholesale", [30, 28, 27, 29, 31, 30]],
    ],
    focus: "Retail",
    note: "Mar: till outage, no count",
    title: "",
  },
  bubble: {
    items: [
      ["North", 4, 12, 90],
      ["South", 7, 9, 40],
      ["East", 2, 15, 60],
      ["West", 5, 6, null],
    ],
    named: ["North"],
    size: "headcount",
    note: "West: headcount not yet counted",
    title: "",
  },
  "column-with-line": {
    periods: ["Q1", "Q2", "Q3", "Q4"],
    columns: [["Net cash flow, $B", [12, -8, 20, 15]]],
    line: [["Return on capital, %", [6.1, 4.2, null, 7.5]]],
    note: "Q3: return not yet audited",
    title: "",
  },
  "stacked-column": {
    periods: ["2025", "2026"],
    parts: [
      ["Other", [5, 6]],
      ["Retail", [40, 42]],
      ["Online", [20, 30]],
    ],
    focus: "Online",
    title: "",
  },
  waterfall: {
    start: ["FY25", 200],
    steps: [
      ["Price", 30],
      ["Mix", 0],
      ["Costs", -45],
    ],
    end: "FY26",
    suffix: "%",
  },
  histogram: {
    from: 20,
    width: 10,
    counts: [6, 14, 22, 19, 12, 7],
    open: "first",
    focus: [null, 30],
    measure: "Age at first job, years",
    subtitle: "Graduates in the 2026 survey, number of people",
    suffix: "",
  },
  "variance-chart": {
    rows: [
      ["Energy", 3.4],
      ["Staff", -1.2],
      ["Rent", 0],
      ["Travel", null],
    ],
    better: "lower",
    order: "given",
    subtitle: "Operating cost against budget by line, FY26, $M",
  },
  gauge: { value: 7.4, minimum: 0, maximum: 10, target: 8, targetName: "Standard", suffix: "", title: "" },
  "diverging-bar": {
    rows: [
      ["Leeds", [5, 10, 20, 45, 20]],
      ["York", [8, 12, 25, 40, 15]],
      ["Hull", [11, 18, 22, 37, 12]],
    ],
    total: "",
    order: "given",
    title: "",
  },
  "target-against-actual": {
    rows: [
      ["Cardiology", 94, 92],
      ["Orthopaedics", null, 92],
      ["Dermatology", 97, 92],
    ],
    actual: "Q3 2026",
    target: "Standard",
    focus: "",
    order: "given",
    suffix: "%",
  },
  statement: { kicker: "", statement: "Close the Leeds plant by June", support: "Saves $3.1M a year" },
  recommendation: {
    statement: "Close the Leeds plant by June 2027",
    status: "Decision needed by 14 March",
    reasons: ["Saves $3.1M a year", "Moves 140 jobs to Hull with no layoffs"],
  },
  "problem-and-solution": {
    problem: "What we found",
    solution: "What we recommend",
    pairs: [
      { problem: "Returns take 21 days to refund", solution: "Refund on scan at the depot" },
      { problem: "Stock counts drift by 4% a month", solution: "Count one aisle a day\nLock bins after the count" },
    ],
    connector: "none",
  },
  comparison: {
    options: [
      { heading: "Lease", points: "No capital outlay\nHigher cost after year four" },
      { heading: "Buy", points: "$2.4M up front\nAsset on our books" },
      { heading: "Wait a year", points: "Prices may fall\nCapacity short in Q3" },
    ],
    focus: "Buy",
  },
  pie: {
    parts: [
      ["Online", 62],
      ["Stores", 30],
      ["Other", 8],
    ],
    focus: "Online",
    variant: "pie",
    title: "",
  },
  "composition-bar": {
    parts: [
      ["Under 25", 12],
      ["25 to 44", 41],
      ["45 to 64", 33],
      ["65 and over", 14],
    ],
    focus: "",
    order: "given",
    scale: "ordered",
  },
  "share-box": { share: 0.6, label: "Online: **60%**, $1.2B", whole: "Total sales: $2B" },
  "two-by-two": {
    yAxis: "Impact",
    xAxis: "Ease",
    quadrants: [
      { action: "Plan", members: "New pricing" },
      { action: "Do now", members: "Self checkout\nLocal ranges" },
      { action: "Drop", members: "Loyalty app" },
      { action: "Batch", members: "Shelf labels" },
    ],
    focus: "Do now",
  },
  "driver-equation": {
    drivers: [
      { name: "Users", note: "2.1M a month" },
      { name: "Revenue per user", note: "$4.10, up 8%" },
    ],
    result: "Revenue",
    resultNote: "$8.6M a month",
    focus: "",
  },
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
  "progress-bars": {
    goals: [
      { goal: "Stores on the new layout", period: "by 2027", value: 18, target: 45 },
      { goal: "Orders delivered next day", period: "by 2026", value: 94, target: 90 },
      { goal: "Suppliers on the new contract", period: "by 2028", value: null, target: 80 },
    ],
    focus: "Orders delivered next day",
    title: "",
    suffix: "%",
  },
  "dot-plot": {
    dots: ["Women", "Men"],
    rows: [
      ["Under $50k", [8, 12]],
      ["$50k to $250k", [61, 74]],
      ["$250k to $1M", [212, null]],
    ],
    join: "gap",
    order: "given",
    focus: "",
    suffix: "",
    note: "$250k to $1M: too few men in the sample",
    title: "",
  },
  "kpi-dashboard": {
    periods: ["Jul", "Aug", "Sep", "Oct"],
    measures: [
      { name: "Orders shipped on time", unit: "%", target: 95, values: [93.5, 94.1, 95.6, 96.2] },
      { name: "Average days to deliver", unit: " days", target: 3, better: "down", values: [3.4, 3.3, 3.1, 3.2] },
      { name: "Parcels lost", values: [41, 37, null, 30] },
    ],
  },
  "sparkline-table": {
    periods: ["Jul", "Aug", "Sep", "Oct"],
    measures: [
      { name: "Orders shipped on time", unit: "%", target: 95, group: "Delivery", values: [93.5, 94.1, 95.6, 96.2] },
      {
        name: "Average days to deliver",
        unit: " days",
        target: 3,
        better: "down",
        group: "Delivery",
        values: [3.4, 3.3, 3.1, 3.2],
      },
      { name: "Parcels lost", group: "Loss", values: [41, 37, null, 30] },
    ],
  },
  butterfly: {
    groups: ["Online", "In store"],
    rows: [
      ["Under 30", [41, 18]],
      ["30–49", [44, 47]],
      ["50 and over", [15, null]],
    ],
    subtitle: "Customers by age band, % of each channel, FY26",
  },
  treemap: {
    rows: [
      ["Payroll", 52],
      ["Rent", 21],
      ["Energy", 12],
      ["Travel", 9],
      ["Software", null],
    ],
    focus: "Rent",
    suffix: "%",
    note: "Software: billed next quarter",
  },
  "ranked-list": {
    rows: [
      ["Dublin", 31],
      ["Porto", 31],
      ["Lisbon", null],
      ["Rest of Europe", 38],
    ],
    focus: "Dublin",
    suffix: "%",
    title: "",
    subtitle: "Top 3 of 24 cities by share of online orders, FY26, %",
  },
  gantt: {
    tasks: [
      { group: "Open stores", task: "Sign store leases", start: "2027-02-01", end: "2027-03-31", owner: "Lea" },
      { group: "Open stores", task: "Fit the stores", start: "2027-04-01", end: "~2027-06-30", owner: "" },
      { group: "Grow online", task: "Rebuild the app", start: "2027-03-01", end: "2027-08-31", owner: "Ana" },
    ],
    milestones: [{ group: "Open stores", milestone: "First store opened", date: "2027-07-01" }],
    today: "2027-05-03",
    focus: "Fit the stores",
  },
  workstreams: {
    work: [
      { team: "Store team", work: "Sign leases", start: "2027-03", end: "2027-05" },
      { team: "Store team", work: "Open stores", start: "2027-06", end: "2027-12" },
      { team: "Tech team", work: "Rebuild the app", start: "2027-03", end: "2027-08" },
      { team: "Tech team", work: "Train staff", start: "2027-06", end: "2027-07" },
    ],
    handoffs: [{ team: "Store team", handoff: "App live", date: "2027-08" }],
    period: "quarter",
    focus: "Tech team",
  },
  roadmap: {
    themes: ["Open stores", "Grow online"],
    items: [
      { theme: "Open stores", label: "Pilot", start: "2027-03", end: "2027-08" },
      { theme: "Open stores", label: "Roll out", start: "2027-09", end: "2028-02" },
      { theme: "Grow online", label: "New app", start: "2027-05", end: "2027-12" },
      { theme: "Grow online", label: "Click and collect", start: "2027-10", end: "2028-03" },
    ],
    milestones: [{ label: "Go-live", date: "2027-12" }],
    period: "quarter",
    focus: "New app",
  },
  scatter: {
    items: [
      ["Oslo", 2.1, 14.2],
      ["Bergen", 1.5, 11.8],
      ["Trondheim", 3.4, 9.6],
      ["Stavanger", 2.8, 12.4],
      ["Tromsø", 4.2, 7.9],
      ["Drammen", 3.9, 8.8],
      ["Fredrikstad", 4.8, 7.1],
      ["Kristiansand", 5.3, 6.4],
      ["Bodø", null, 6.0],
    ],
    named: ["Oslo"],
    averages: "none",
    note: "Bodø: size not yet measured",
    title: "",
  },
  slope: {
    rows: [
      ["North", [40, 60]],
      ["South", [55, null]],
    ],
    focus: [],
    suffix: "",
    note: "South: 2025 survey not yet run",
    title: "",
  },
  takeaways: {
    points: [
      { lead: "Margins held at 41% in every region", support: "Two points above the plan" },
      { lead: "Churn fell to 3% after the new onboarding", support: "" },
      { lead: "Freight costs rose 6% and need a new contract", support: "Renewal is due in March" },
    ],
    marker: "number",
  },
  list: {
    heading: "Where the savings come from",
    items: ["Procurement\nFewer suppliers", "IT", "Facilities"],
    marker: "number",
  },
  "message-with-support": {
    message: "The Leeds plant costs more than it earns",
    supports: [
      { heading: "Falling orders", body: "Orders fell 22% in two years", icon: "" },
      { heading: "Rising costs", body: "Energy now takes 31% of its budget", icon: "" },
    ],
  },
  "text-columns": {
    columns: [
      {
        heading: "Costs fall with scale",
        text: "Each new depot cuts the cost of a delivery by 6%, because vans share routes and loads.",
      },
      { heading: "Service holds at peak", text: "Next-day delivery held at 97% through December, with no extra hire." },
    ],
  },
  themes: {
    themes: [
      {
        theme: "Drivers want fixed routes",
        quote: "I know every door on my route; a new one costs me an hour.",
        by: "Driver, Leeds",
        raised: "Raised by 8 of 12 drivers",
      },
      { theme: "Depots plan loads by hand", quote: "", by: "", raised: "Raised by 6 of 12 drivers" },
    ],
  },
  principles: {
    principles: [
      {
        name: "Serve the nearest depot first",
        explanation: "Orders go to the closest depot with stock, even when another is cheaper.",
      },
      {
        name: "Keep one van per route",
        explanation: "A driver who knows the route delivers 14% more parcels a day.\nSwap vans only for repairs",
      },
    ],
    marker: "plain",
  },
  "questions-and-answers": {
    topic: "",
    questions: [
      { question: "Will prices rise?", answer: "No. Prices hold until the new contract in June." },
      { question: "Who do I call with a problem?", answer: "Your account manager, as today." },
    ],
  },
  "findings-and-implications": {
    found: "What the survey found",
    means: "What we should do",
    pairs: [
      { finding: "Half of customers order on a phone.", implication: "Fix the checkout on small screens first." },
      {
        finding: "Delivery costs rose 9% this year.",
        implication: "Charge for next-day delivery\nKeep standard delivery free",
      },
    ],
  },
  "situation-complication-resolution": {
    situationLabel: "Where we are",
    situation: "We sell through 40 stores.",
    complicationLabel: "What has changed",
    complication: "Visits fell 6% this year.",
    resolutionLabel: "What we propose",
    resolution: "Open delivery hubs in 12 cities\nClose the 5 weakest stores",
  },
  question: { lead: "Part 2", question: "Why do customers leave in the first month?", followUp: "" },
  "callout-box": {
    label: "Note",
    note: "Figures for 2026 are estimates\nRivals' figures come from their annual reports",
    icon: "info",
  },
  definition: {
    term: "Churn",
    spelled: "",
    meaning: "The share of customers who stop paying in a month.",
    source: "Finance glossary, 2026",
  },
  hypothesis: {
    hypotheses: [{ hypothesis: "Loyalty members spend more after a price cut", test: "", status: "testing" }],
    basis: "Tests run by the pricing team",
  },
  assumptions: {
    assumptions: [
      { assumption: "Prices rise with inflation", value: "3% a year", confidence: "high" },
      { assumption: "Every store renews its lease", value: "", confidence: "medium" },
    ],
    basis: "",
  },
  "the-ask": {
    figure: "",
    ask: "Approve closing the Leeds plant by June",
    uses: [
      { amount: "", use: "Staff offered roles in Sheffield" },
      { amount: "", use: "Orders moved within eight weeks" },
    ],
  },
  timeline: {
    steps: [
      { date: "May", label: "Sign the lease", note: "Two sites" },
      { date: "July", label: "Fit out", note: "Eight weeks" },
      { date: "September", label: "Open", note: "Both sites" },
    ],
    focus: "Open",
  },
  pyramid: {
    tiers: [
      { name: "Elimination", caption: "Remove the hazard from the site" },
      { name: "Engineering controls", caption: "" },
      { name: "Protective equipment", caption: "Masks, gloves and harnesses" },
    ],
    order: "Effectiveness rises to the top",
  },
  "maturity-ladder": {
    levels: [
      { name: "Initial", description: "Work depends on a few people", next: "write each process down" },
      { name: "Managed", description: "Teams follow written processes", next: "measure every process monthly" },
      { name: "Measured", description: "", next: "" },
    ],
    current: "Managed",
    target: "",
  },
  "concentric-circles": {
    rings: [{ name: "Health system" }, { name: "Trust" }, { name: "Hospital" }, { name: "Ward" }],
    focus: "Ward",
  },
  "swimlane-flow": {
    lanes: ["Patient", "Clinic"],
    steps: [
      { lane: "Patient", step: "Books a visit" },
      { lane: "Clinic", step: "Sees the patient" },
      { lane: "Patient", step: "Pays the bill" },
    ],
  },
  framework: {
    model: "Digital strategy: three pillars and their enablers",
    elements: [
      { name: "Digital producer", findings: "Two software exporters of scale" },
      { name: "Digital economy", findings: "" },
      { name: "Digital government", findings: "Tax filing online since 2024" },
    ],
    enabler: [{ name: "Enablers", findings: "Fibre reaches 61% of homes" }],
  },
  venn: {
    sets: [{ name: "Need it" }, { name: "Do it well" }, { name: "Rivals weak" }],
    zones: [{ in: "Need it + Do it well + Rivals weak", says: "Sweet spot" }],
  },
  "value-chain": {
    stages: [
      { name: "Mining", detail: "Dig the ore", value: "8% of the price" },
      { name: "Smelting", detail: "", value: "" },
      { name: "Selling", detail: "Ship the metal\nInvoice buyers", value: "70% of the price" },
    ],
    support: "",
    focus: "Smelting",
  },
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
  "history-timeline": {
    events: [
      { date: "1990s", event: "Firm founded", change: "Ten staff in one office" },
      { date: "2008-Q2", event: "Shares listed", change: "Capital raised for growth" },
      { date: "2019-03", event: "Rival bought", change: "Market share doubles" },
    ],
    today: "2026-11",
  },
  fishbone: {
    effect: "Why did 12% of repairs miss the two-hour window?",
    categories: [
      { name: "People", causes: "Too few night engineers" },
      { name: "Parts", causes: "Vans stocked weekly\nWrong part ordered" },
      { name: "Routing", causes: "" },
    ],
    note: "",
  },
  "hub-and-spoke": {
    hub: "Shared service desk",
    detail: "",
    items: [{ name: "Payroll" }, { name: "IT support", detail: "Fixes laptops in a day" }, { name: "Travel" }],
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
}
