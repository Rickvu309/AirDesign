export const state: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  assumptions: {
    assumptions: [
      { assumption: "Prices rise with inflation", value: "3% a year", confidence: "high" },
      { assumption: "Every store renews its lease", value: "", confidence: "medium" },
    ],
    basis: "",
  },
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
  disclaimer: { notices: [{ heading: "Freight estimates", text: "The operating-cost estimates exclude freight." }] },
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
  glossary: {
    entries: [
      { term: "Flare", meaning: "A signal marking a safe landing point." },
      { term: "Landing zone", meaning: "The area cleared for an aircraft to land." },
    ],
    title: "What marks a safe landing",
  },
  hypothesis: {
    hypotheses: [{ hypothesis: "Loyalty members spend more after a price cut", test: "", status: "testing" }],
    basis: "Tests run by the pricing team",
  },
  "learning-objectives": { heading: "By the end of this workshop, finance apprentices will be able to" },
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
  "problem-and-solution": {
    problem: "What we found",
    solution: "What we recommend",
    pairs: [
      { problem: "Returns take 21 days to refund", solution: "Refund on scan at the depot" },
      { problem: "Stock counts drift by 4% a month", solution: "Count one aisle a day\nLock bins after the count" },
    ],
    connector: "none",
  },
  question: { lead: "Part 2", question: "Why do customers leave in the first month?", followUp: "" },
  "questions-and-answers": {
    topic: "",
    questions: [
      { question: "Will prices rise?", answer: "No. Prices hold until the new contract in June." },
      { question: "Who do I call with a problem?", answer: "Your account manager, as today." },
    ],
  },
  "quiz-question": { answerKey: "C" },
  recommendation: {
    statement: "Close the Leeds plant by June 2027",
    status: "Decision needed by 14 March",
    reasons: ["Saves $3.1M a year", "Moves 140 jobs to Hull with no layoffs"],
  },
  references: { startAt: 3, entries: ["Hoare CAR. Quicksort.\nComput J. 1962;5(1):10-6."] },
  "situation-complication-resolution": {
    situationLabel: "Where we are",
    situation: "We sell through 40 stores.",
    complicationLabel: "What has changed",
    complication: "Visits fell 6% this year.",
    resolutionLabel: "What we propose",
    resolution: "Open delivery hubs in 12 cities\nClose the 5 weakest stores",
  },
  statement: { kicker: "", statement: "Close the Leeds plant by June", support: "Saves $3.1M a year" },
  "summary-box": {
    title: "One depot can test later dispatch",
    points: [
      "Late orders account for 20% of calls at the Leeds depot.",
      "The depot needs approval to trial a later dispatch.",
    ],
  },
  takeaways: {
    points: [
      { lead: "Margins held at 41% in every region", support: "Two points above the plan" },
      { lead: "Churn fell to 3% after the new onboarding", support: "" },
      { lead: "Freight costs rose 6% and need a new contract", support: "Renewal is due in March" },
    ],
    marker: "number",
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
  "the-ask": {
    figure: "",
    ask: "Approve closing the Leeds plant by June",
    uses: [
      { amount: "", use: "Staff offered roles in Sheffield" },
      { amount: "", use: "Orders moved within eight weeks" },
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
}
