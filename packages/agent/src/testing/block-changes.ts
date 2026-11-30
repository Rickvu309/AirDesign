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
  roadmap: {
    workstreams: ["Open stores", "Grow online"],
    items: [
      { workstream: "Open stores", label: "Pilot", start: "2027-03", end: "2027-08" },
      { workstream: "Open stores", label: "Roll out", start: "2027-09", end: "2028-02" },
      { workstream: "Grow online", label: "New app", start: "2027-05", end: "2027-12" },
      { workstream: "Grow online", label: "Click and collect", start: "2027-10", end: "2028-03" },
    ],
    milestones: [{ label: "Go-live", date: "2027-12" }],
    period: "quarter",
    focus: "New app",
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
}
