import * as doom from "@airdesign/doom"

import { looksOf, type Scenario } from "./suite-architecture.js"

const insert = (slide: string, props: Readonly<Record<string, unknown>>) =>
  `insert({ kind: "block", block: "operating-rhythm", parent: "${slide}", ...${JSON.stringify(props)} })`

const named = (end: doom.Doom, name: string) => looksOf(end).some(({ node }) => doom.propOf(node, "name") === name)

const forums = [
  { cadence: "Quarterly", forum: "Board review", chair: "Board chair", decides: "Strategy and capital plan" },
  { cadence: "Monthly", forum: "Executive committee", chair: "CEO", decides: "Budget shifts above €2m" },
  { cadence: "Monthly", forum: "Investment committee", chair: "CFO", decides: "Projects above €500k" },
  { cadence: "Weekly", forum: "Operations review", chair: "COO", decides: "Staffing and supply fixes" },
]

export const operatingRhythm: Scenario = {
  id: "operating-rhythm-governance",
  prompt:
    "Show our governance rhythm: the board review meets quarterly, chaired by the board chair, and decides strategy and the capital plan. Monthly, the CEO chairs the executive committee (budget shifts above €2m) and the CFO chairs the investment committee (projects above €500k). Weekly, the COO chairs the operations review on staffing and supply fixes.",
  theme: "consulting",
  script: (slide) => insert(slide, { forums }),
  landed: (end) =>
    ["Cadence: Quarterly", "Cadence: Weekly", "Forum: Investment committee", "Decides: Operations review"].every(
      (name) => named(end, name),
    ),
  wrong: (slide) => insert(slide, { forums: forums.map((forum) => ({ ...forum, cadence: "Monthly" })) }),
  reason: "tool",
}
