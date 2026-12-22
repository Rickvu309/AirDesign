import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"

export type DeckBrief = {
  readonly id: string
  readonly archetype: string
  readonly prompt: string
  readonly audience: string
  readonly slides: { readonly min: number; readonly max: number }
  readonly facts: readonly string[]
  readonly criteria: readonly string[]
  readonly start?: () => doom.Doom
}

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })

const crowded = (title: string, body: string) => ({
  name: title,
  children: [
    {
      type: "shape" as const,
      props: { role: "title" as const, box: box(80, 60, 1760, 90), text: doom.textFromMarkdown(title, "title") },
    },
    { type: "shape" as const, props: { box: box(80, 180, 1760, 840), text: doom.textFromMarkdown(body, "body") } },
  ],
})

const original = doom.doomFromTree({
  theme: testTheme,
  slides: [
    crowded("Company update", "- Revenue $12M\n- 3 regions\n- 85% renewal\n- Hiring 24 engineers"),
    crowded("Revenue", "- Revenue reached $12M this year across all of our regions and segments combined"),
    crowded("Customers", "- 85% renewal across 3 regions\n- Strongest in the north\n- Weakest in the south"),
    crowded("Hiring", "- We are hiring 24 engineers\n- Mostly platform\n- Some data"),
  ],
}).doom

export const deckBriefs: readonly DeckBrief[] = [
  {
    id: "seed-pitch",
    archetype: "Seed pitch",
    prompt:
      "Make a seed pitch for Docklight, software that books dock doors for mid-size warehouses. Trucks wait 2.4 hours on average at the dock; pilots cut that to 38 minutes. 14 warehouses pay $1,800 a month. We are raising $3M to reach 120 warehouses.",
    audience: "Seed investors deciding in one meeting",
    slides: { min: 8, max: 12 },
    facts: ["Docklight", "2.4 hours", "38 minutes", "14 warehouses", "$1,800", "$3M", "120"],
    criteria: [
      "The problem slide shows the wait in hours, large",
      "Traction shows paying warehouses and monthly price together",
      "The ask names the amount and the milestone it buys",
    ],
  },
  {
    id: "board-decision",
    archetype: "Executive board decision",
    prompt:
      "Make a board deck asking approval to close the Leeds plant. It loses £4.1M a year, moving output to Sheffield costs £6.5M once, and the payback is 19 months. 230 roles are affected; 140 move to Sheffield.",
    audience: "Board members voting on one decision",
    slides: { min: 5, max: 9 },
    facts: ["Leeds", "£4.1M", "£6.5M", "19 months", "230", "140", "Sheffield"],
    criteria: [
      "The decision asked for is on the first content slide",
      "Options are compared side by side with a recommendation",
      "Risks and people impact have their own slide",
    ],
  },
  {
    id: "launch-keynote",
    archetype: "Product launch keynote",
    prompt:
      "Make a keynote launching Lumen 2, a desk lamp that tunes its colour to the hour. Battery lasts 40 hours, it charges in 90 minutes, it ships on 3 March for $149.",
    audience: "Press and customers in a hall",
    slides: { min: 8, max: 14 },
    facts: ["Lumen 2", "40 hours", "90 minutes", "3 March", "$149"],
    criteria: [
      "One idea per slide with very few words",
      "Price and date land together near the end",
      "Hero slides give the product most of the page",
    ],
  },
  {
    id: "architecture-deep-dive",
    archetype: "Technical architecture deep dive",
    prompt:
      "Make an architecture review for moving checkout from a monolith to 6 services behind an API gateway with an event bus. p99 latency must stay under 250 ms; we handle 12,000 orders a minute at peak.",
    audience: "Senior engineers reviewing a design",
    slides: { min: 6, max: 12 },
    facts: ["6 services", "API gateway", "event bus", "250 ms", "12,000"],
    criteria: [
      "A diagram shows the services and how events flow between them",
      "Current and target states are shown apart",
      "Each risk names a mitigation",
    ],
  },
  {
    id: "metrics-readout",
    archetype: "Financial and metrics readout",
    prompt:
      "Make the Q3 business review. Revenue $48.2M, up 17% year on year. Gross margin 61%. Net revenue retention 118%. Churn fell from 2.9% to 2.1%. Cash on hand $92M.",
    audience: "Leadership team reading before a review",
    slides: { min: 6, max: 10 },
    facts: ["$48.2M", "17%", "61%", "118%", "2.9%", "2.1%", "$92M"],
    criteria: [
      "Each metric slide has a takeaway title stating what the number means",
      "Charts show change over time, not single values",
      "Numbers match the brief exactly",
    ],
  },
  {
    id: "strategy-narrative",
    archetype: "Strategy narrative",
    prompt:
      "Make a strategy deck for a regional grocer facing discounters. Three moves over 3 years: private label to 30% of sales, 40 stores remodelled, and a loyalty app reaching 2 million members.",
    audience: "Executive team aligning on direction",
    slides: { min: 7, max: 12 },
    facts: ["30%", "40 stores", "2 million", "3 years"],
    criteria: [
      "The storyline reads from the titles alone",
      "The three moves are introduced together, then one slide each",
      "A roadmap places the moves in time",
    ],
  },
  {
    id: "competitive-analysis",
    archetype: "Competitive analysis",
    prompt:
      "Make a competitive analysis of Northwind against Contoso, Fabrikam and Tailspin across price, setup time, integrations and support. Northwind sets up in 2 days against 3 weeks for Contoso.",
    audience: "Sales leaders preparing for deals",
    slides: { min: 5, max: 9 },
    facts: ["Northwind", "Contoso", "Fabrikam", "Tailspin", "2 days", "3 weeks"],
    criteria: [
      "A comparison table or matrix covers every rival on every axis",
      "Where we win and lose is stated plainly",
      "A positioning map places all four",
    ],
  },
  {
    id: "deck-redesign",
    archetype: "Existing deck redesign",
    prompt:
      "Redesign this deck so it looks consulting grade. Keep every number and claim: revenue $12M, 3 regions, 85% renewal, hiring 24 engineers. Fix crowded slides and make the story clear.",
    audience: "The deck's owner, presenting it next week",
    slides: { min: 4, max: 8 },
    facts: ["$12M", "3 regions", "85%", "24 engineers"],
    criteria: [
      "Every number from the original survives",
      "No slide is denser than the original",
      "Layouts vary instead of repeating one bullet page",
    ],
    start: () => original,
  },
  {
    id: "annual-review",
    archetype: "Annual review from given figures",
    prompt: [
      'Make one new wide deck named "Northwind 2026 annual review" with exactly 12 slides, one per item below, in this order. Keep the words given; design each slide yourself.',
      "",
      '1. Title slide: "Northwind 2026 annual review", subtitle "Board meeting, January 2027".',
      '2. "Revenue grew 18% to $412M": bar chart of revenue by year in $M, 2022 248, 2023 291, 2024 322, 2025 349, 2026 412. Source: Company accounts.',
      '3. "North led growth": bar chart of 2026 revenue by region in $M, North 150, South 104, East 92, West 66.',
      '4. "Margin rose four points to 21%": line chart of operating margin by year, 2022 14%, 2023 15%, 2024 17%, 2025 17%, 2026 21%.',
      '5. "Three moves drove the year": three columns, Pricing (+$22M), New stores (+$31M), Online (+$10M).',
      '6. "Online is now a quarter of sales": big number 25%, up from 16% in 2025.',
      '7. "Costs grew slower than sales": table of costs in $M for 2025 and 2026, Staff 98 and 104, Rent 41 and 44, Logistics 37 and 39, Marketing 22 and 27.',
      '8. "Customer satisfaction hit a record": big number 87 NPS, up from 79.',
      '9. "Risks to watch in 2027": three risks, Supplier concentration, Wage inflation, Currency.',
      '10. "Plan for 2027": a timeline of four quarters, Q1 open 6 stores, Q2 launch app, Q3 enter Benelux, Q4 renew logistics contract.',
      '11. "Targets for 2027": revenue $470M, margin 22%, online share 30%.',
      '12. "We ask the board to approve the 2027 plan": closing slide.',
    ].join("\n"),
    audience: "Board members at the January meeting",
    slides: { min: 12, max: 12 },
    facts: ["$412M", "18%", "21%", "25%", "87", "$470M", "Benelux"],
    criteria: [
      "Every figure is drawn from the numbers given, in the right proportion",
      "Revenue, regions, margin and costs each use the chart or table the brief names",
      "The twelve slides keep the given order and words",
    ],
  },
]
