import { blockDefinitions } from "./catalog/index.js"
import { type Evidence, isSlideJob, jobEvidence, type SlideJob, slideJobDescriptions } from "./families/kit/index.js"

type Example = {
  readonly block: string
  readonly use: string
  readonly props: Readonly<Record<string, unknown>>
}

const jobExamples = {
  title: [
    {
      block: "statement",
      use: "Open with the deck’s central claim and one line of context.",
      props: {
        kicker: "Operations review, December 2026",
        statement: "Regional intake can halve its review time",
        support: "Results from a six-week test across three service desks",
      },
    },
    {
      block: "question",
      use: "Open a section with the question the next slides answer.",
      props: {
        lead: "Rollout",
        question: "Which service desk should switch first?",
        followUp: "The next three slides compare volume, staffing and readiness.",
      },
    },
  ],
  agenda: [
    {
      block: "agenda",
      use: "Give a timed agenda with a decision or discussion marked for each item.",
      props: {
        items: [
          { topic: "Regional intake pilot findings", time: "10 min", lead: "Imani", purpose: "Information" },
          { topic: "Staffing and training for shared triage", time: "15 min", lead: "Dev", purpose: "Discussion" },
          { topic: "Rollout scope and funding", time: "20 min", lead: "Noah", purpose: "Decision" },
        ],
        focus: "Rollout scope and funding",
      },
    },
    {
      block: "learning-objectives",
      use: "State what people will be able to do after a workshop.",
      props: {
        heading: "After the workshop, reviewers can",
        objectives: [
          "Identify duplicate requests in the shared queue",
          "Route an incomplete eligibility review to its service desk",
          "Escalate requests near the response deadline",
        ],
      },
    },
  ],
  recommendation: [
    {
      block: "recommendation",
      use: "Make one recommendation and give the evidence that earns it.",
      props: {
        title: "Three desks should adopt shared triage",
        statement: "Switch the North, Central and West desks in January.",
        heading: "Why expand now",
        reasons: [
          "Median review time fell from 38 to 19 hours during the pilot",
          "The shared queue cleared 92% of requests within two days",
          "Existing desk leads can run the rollout without new hires",
        ],
      },
    },
    {
      block: "the-ask",
      use: "Ask for funding and show what it buys.",
      props: {
        figure: "$180K",
        ask: "to open a shared intake desk for three regional clinics",
        uses: [
          { amount: "$96K", use: "Two part-time intake reviewers for one year" },
          { amount: "$54K", use: "Eligibility and referral workflow integration" },
          { amount: "$30K", use: "Training and six months of launch support" },
        ],
      },
    },
  ],
  "key-number": [
    {
      block: "kpi",
      use: "Feature a single figure and name the target or prior result.",
      props: {
        value: "92%",
        label: "Requests reviewed within two business days",
        reference: "+7 points vs the 85% service target",
      },
    },
    {
      block: "stat-strip",
      use: "Show a small set of headline measures with equal weight.",
      props: {
        figures: [
          { figure: "1,284", label: "New requests reviewed in November" },
          { figure: "19 h", label: "Median time to first eligibility review" },
          { figure: "6%", label: "Requests returned for missing documents" },
        ],
      },
    },
  ],
  comparison: [
    {
      block: "bar",
      use: "Rank categories by the same measure. Use horizontal bars for long category names.",
      props: {
        title: "Manual triage took twice as long as shared triage",
        subtitle: "Median time to first eligibility review, Nov 2026, hours",
        rows: [
          ["Shared services with manual triage", 38],
          ["Dedicated desk with a local queue", 29],
          ["Shared intake with pooled triage", 19],
        ],
        focus: "Shared intake with pooled triage",
        source: "November 2026 intake queue export",
      },
    },
    {
      block: "comparison",
      use: "Set two or three options beside each other when the tradeoffs are in words.",
      props: {
        options: [
          {
            heading: "Keep separate desk queues",
            points: "Local teams keep control\nHandoffs still need email\nNo training required",
          },
          {
            heading: "Pool the eligibility review queue",
            points: "One queue for three desks\nTwo weeks of reviewer training\nSame staffing as today",
          },
        ],
        focus: "Pool the eligibility review queue",
      },
    },
  ],
  trend: [
    {
      block: "line",
      use: "Trace a measure across periods and mark when the intervention began.",
      props: {
        title: "Review time fell to 19 hours during the pilot",
        subtitle: "Weekly median time to first eligibility review, hours",
        periods: ["Oct 12", "Oct 19", "Oct 26", "Nov 2", "Nov 9", "Nov 16"],
        series: [["Regional pilot desks", [38, 37, 38, 29, 23, 19]]],
        focus: "Regional pilot desks",
        marker: "Nov 2",
        markerLabel: "Shared triage starts",
        source: "October–November 2026 intake queue export",
      },
    },
    {
      block: "kpi-with-trend",
      use: "Show the latest level against a target and keep the earlier values in view.",
      props: {
        title: "First-contact resolution passed the service target",
        subtitle: "First-contact resolution rate, by month",
        periods: ["May", "Jun", "Jul", "Aug", "Sep", "Oct"],
        series: [["Eligibility and referral support", [78, 79, 81, 85, 88, 92]]],
        target: 90,
        targetName: "Service target",
        focus: "Eligibility and referral support",
      },
    },
  ],
  breakdown: [
    {
      block: "composition-bar",
      use: "Show how categories add up to a whole.",
      props: {
        title: "Eligibility reviews account for half of intake work",
        subtitle: "Work logged during the November pilot, % of reviewer hours",
        parts: [
          ["Eligibility and insurance review", 50],
          ["Referral routing", 27],
          ["Document follow-up", 15],
          ["Other work", 8],
        ],
        focus: "Eligibility and insurance review",
      },
    },
    {
      block: "waterfall",
      use: "Show which gains and losses explain the change between two totals.",
      props: {
        title: "External referrals lifted monthly intake to 850",
        subtitle: "Monthly requests and net changes by channel, Sep to Oct 2026",
        start: ["September", 720],
        steps: [
          ["Hospital referrals", 105],
          ["Community referrals", 60],
          ["Walk-ins", -35],
        ],
        end: "October",
        source: "Regional intake register, October 2026",
      },
    },
  ],
  process: [
    {
      block: "process-flow",
      use: "Show sequential steps and what happens in each.",
      props: {
        steps: [
          { name: "Receive the referral", how: "Record all requests in one queue" },
          { name: "Check referrals", how: "Return only incomplete requests" },
          { name: "Assign the clinical team", how: "Route by region and specialty" },
          { name: "Confirm the handoff", how: "Notify the referrer within two days" },
        ],
        focus: "Check referrals",
      },
    },
    {
      block: "how-it-works",
      use: "Explain a short journey from the reader’s point of view.",
      props: {
        steps: [
          { label: "Submit your referral", caption: "Upload the form and eligibility documents" },
          { label: "Track the eligibility review", caption: "See who is reviewing your case" },
          { label: "Get a confirmation", caption: "Receive the care team’s contact details" },
        ],
      },
    },
  ],
  timeline: [
    {
      block: "milestones",
      use: "Put a few named events and decision dates on one track.",
      props: {
        milestones: [
          { date: "2026-11", label: "Pilot complete", state: "done" },
          { date: "2027-01", label: "North desk starts shared triage", state: "planned" },
          { date: "2027-03", label: "Review service targets and staffing", state: "planned" },
          { date: "2027-06", label: "Decide on wider rollout", state: "planned" },
        ],
        focus: "Decide on wider rollout",
      },
    },
    {
      block: "roadmap",
      use: "Show parallel workstreams, their durations and a shared milestone.",
      props: {
        themes: ["Service operations", "Systems integration"],
        items: [
          { theme: "Service operations", label: "Train North desk reviewers", start: "2027-01", end: "2027-03" },
          { theme: "Service operations", label: "Move Central and West desk queues", start: "2027-04", end: "2027-06" },
          { theme: "Systems integration", label: "Connect the referral register", start: "2027-01", end: "2027-06" },
        ],
        milestones: [{ label: "Rollout review", date: "2027-06" }],
        period: "quarter",
        focus: "Rollout review",
      },
    },
  ],
  quote: [
    {
      block: "customer-quote",
      use: "Give one person’s words room, with their role and organisation.",
      props: {
        words: "I used to call three desks to check a referral. Now I can see who has it before I pick up the phone.",
        person: "Rina Sethi",
        role: "Regional Clinic Operations Manager",
        company: "Harbour Health",
      },
    },
    {
      block: "quote-wall",
      use: "Show a finding that several people describe independently.",
      props: {
        title: "Staff wanted fewer handoffs between queues",
        quotes: [
          { words: "I copied the same form into two systems for every referral.", role: "North reviewer" },
          {
            words: "We only found out an item was urgent after a clinic called.",
            role: "Central lead",
          },
          { words: "A single queue would let us spot requests waiting since Friday.", role: "West trainer" },
        ],
        source: "Nine service desk interviews, November 2026",
      },
    },
  ],
  team: [
    {
      block: "team-grid",
      use: "Introduce peers with names, roles and short relevant experience.",
      props: {
        title: "Three leads will run the shared intake rollout",
        people: [
          { name: "Imani Cole", role: "Service Operations Lead", detail: "Led the six-week intake pilot" },
          { name: "Dev Patel", role: "Clinical Systems Integration Lead", detail: "Owns the referral register" },
          { name: "Rina Sethi", role: "Regional Clinic Operations Manager", detail: "Coordinates the three desks" },
        ],
      },
    },
    {
      block: "org-chart",
      use: "Show reporting lines and name the people who hold each role.",
      props: {
        organisation: "Harbour Health intake",
        date: "from January 2027",
        source: "Operations staffing plan, December 2026",
        posts: [
          {
            role: "Service Operations",
            person: "Imani Cole",
            reports: [
              { role: "Clinical Systems Integration", person: "Dev Patel" },
              { role: "Regional Clinic Operations", person: "Rina Sethi" },
            ],
          },
        ],
      },
    },
  ],
  showcase: [
    {
      block: "case-card",
      use: "Show a concrete intervention and its measured result.",
      props: {
        title: "Two clinics clear new referrals faster",
        cases: [
          {
            client: "North Harbour Community Clinic",
            did: "Moved referrals and documents into the same review queue.",
            figure: "−19 h",
            result: "Median time to first review",
            note: "Six-week pilot compared with October",
          },
          {
            client: "Westside Specialist Outpatient Centre",
            did: "Routed incomplete referrals to a separate follow-up track.",
            figure: "−26%",
            result: "Referrals sent back for missing documents",
            note: "Measured from 480 referrals",
          },
        ],
      },
    },
    {
      block: "screenshot",
      use: "Point out what the product does with a real screen. Set `picture` to the supplied screenshot.",
      props: {
        picture: "",
        device: "none",
        callouts: [
          { text: "Reviewer and position", x: 0.72, y: 0.24 },
          { text: "Documents still needed", x: 0.48, y: 0.63 },
        ],
        caption: "The referral view shows who has the case and what is missing.",
      },
    },
  ],
} satisfies Record<SlideJob, readonly [Example, Example]>

export function blocksFor(evidence: Evidence) {
  return [...blockDefinitions.values()]
    .filter((definition) => definition.evidence.includes(evidence))
    .map(({ name, purpose }) => ({ name, purpose }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}

export function jobGuide(name: string) {
  if (!isSlideJob(name)) return undefined
  const description = slideJobDescriptions[name]
  return {
    description,
    markdown: [
      `# ${name[0]?.toUpperCase()}${name.slice(1).replaceAll("-", " ")}`,
      "",
      description,
      "",
      "## Choose by your evidence",
      ...jobEvidence[name].flatMap((evidence) => [
        "",
        `**${evidence}**`,
        "",
        ...blocksFor(evidence).map(({ name: block, purpose }) => `- \`${block}\`: ${purpose}`),
      ]),
      "",
      'Open `kit/<block>` for its properties and fit, then place it with `insert({ kind: "block", parent: slide, block, ...props })`.',
      "",
      "## Examples",
      ...jobExamples[name].flatMap(({ block, use, props }) => [
        "",
        `### ${block}`,
        "",
        use,
        "",
        `Read \`airdesign_read_skill({ name: "kit/${block}" })\`.`,
        "",
        "```json",
        JSON.stringify({ block, ...props }, null, 2),
        "```",
      ]),
    ].join("\n"),
  }
}

export function jobIndex() {
  const description = "Every slide job and, under each kind of evidence, the blocks that show it."
  const jobs = (Object.keys(jobEvidence) as SlideJob[]).flatMap((job) => [
    `- \`${job}\`. ${slideJobDescriptions[job]}`,
    ...jobEvidence[job].map(
      (evidence) =>
        `  - ${evidence}: ${blocksFor(evidence)
          .map(({ name }) => name)
          .join(", ")}.`,
    ),
  ])
  return {
    description,
    markdown: [
      "# Jobs",
      "",
      description,
      "Find the slide's job, then the line under it that names your evidence, and pick the block there that fits: a chart for figures across categories or periods, a table only when the reader must look up exact values. Then read `kit/<block>` for its properties. Read `kit/jobs/<job>` only when no line fits your evidence: it says what each block is for, with two filled examples.",
      "",
      ...jobs,
    ].join("\n"),
  }
}
