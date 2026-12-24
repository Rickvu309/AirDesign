export const daydreamFigureCopy = {
  bars: { quarters: ["Q1", "Q2", "Q3", "Q4"], moneyOf: (millions: number) => `$${millions.toFixed(1)}m` },
  curve: { note: "One-step sign-up", end: "2.1x", months: ["Jan", "Mar", "May", "Jul"] },
  seats: {
    names: [
      ["Ana", "Product"],
      ["Kofi", "Sales"],
      ["Mei", "Design"],
      ["Jonas", "Finance"],
      ["Priya", "Support"],
    ],
  },
  map: { newYork: "New York", london: "London", singapore: "Singapore", sydney: "Sydney" },
  timeline: {
    steps: [
      ["Mar 3", "Design locked"],
      ["Mar 28", "Private beta"],
      ["Apr 16", "Press briefed"],
      ["May 14", "Doors open"],
    ],
  },
  tiers: {
    plans: [
      ["Solo", "$9", "1 seat", "10 projects"],
      ["Team", "$29", "Unlimited seats", "Brand kit"],
      ["Company", "$79", "Single sign-on", "Priority help"],
    ],
  },
  org: {
    today: "You, today",
    roles: [
      ["Design", "Mei"],
      ["Sales lead", "Open now"],
      ["Engineer", "Open now"],
      ["Support", "Open in May"],
    ],
  },
  radial: { year: "2026", months: "JFMAMJJASOND" },
  heat: { days: ["Mon", "Tue", "Wed", "Thu", "Fri"], first: "Week 1", last: "The last two weeks" },
  sprout: {
    stages: [
      ["Seed", "$3m"],
      ["Series A", "$14m"],
      ["Series B", "$40m"],
      ["Harvest", "$210m"],
    ],
  },
  gantt: { months: ["Jan", "Feb", "Mar", "Apr"], streams: ["Research", "Design", "Build", "Test", "Launch"] },
  matrix: {
    axes: ["Cheap", "Premium", "Hard", "Easy"],
    them: ["The old way", "Big Co", "Fast Co", "Free Co"],
    us: "Us",
  },
  iceberg: { tags: ["What we track", "One supplier", "Nobody on call", "A plan in one head"] },
  layers: { names: ["What people see", "The rules", "The data"] },
  donut: {
    parts: [
      ["Product", 45],
      ["Sales", 28],
      ["Hiring", 17],
      ["Buffer", 10],
    ],
  },
  funnel: {
    steps: [
      ["Visited", "12,400"],
      ["Signed up", "3,100"],
      ["Made a file", "2,480"],
      ["Paid", "860"],
    ],
  },
  network: { nodes: ["Sales", "Support", "Billing", "Product", "Email", "Calls", "Docs", "Finance"] },
  podium: { who: ["The plan", "Us", "Last year"], race: ["Them", "Us", "Everyone"] },
  list: {
    rows: [
      ["1", "What changed", "4 min"],
      ["2", "What it cost", "6 min"],
      ["3", "What we need from you", "8 min"],
      ["4", "Lunch", "The rest"],
    ],
  },
  table: { cards: ["Approve", "Hire", "Stop"] },
  kpis: {
    numbers: [
      ["$3.2m", "Revenue"],
      ["41%", "Margin"],
      ["118", "New customers"],
      ["2.1%", "Churn"],
      ["14 mo", "Runway"],
      ["72", "Promoter score"],
    ],
  },
  pizza: { parts: ["Cheese", "Dough", "Profit"] },
  coffee: { first: "Cup 1", peak: "Cup three", last: "Cup 5" },
  dual: { days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], naps: "Naps a day", revenue: "Revenue" },
  thanks: {
    end: "The end",
    gracias: "Gracias",
    merci: "Merci",
    danke: "Danke",
    thanks: "Thank you",
    sub: "Now ask us the hard question",
  },
} as const
