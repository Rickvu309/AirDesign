import * as doom from "@airdesign/doom"

import { diagramRow, looksOf, type Scenario } from "./suite-architecture.js"

const insert = (slide: string, props: Readonly<Record<string, unknown>>) =>
  `insert({ kind: "block", block: "iceberg", parent: "${slide}", ...${JSON.stringify(props)} })`

const named = (end: doom.Doom, name: string) => looksOf(end).some(({ node }) => doom.propOf(node, "name") === name)

const levels = [
  { name: "Patterns", cause: "Stockouts peak in the week after each promotion ends" },
  { name: "Structures", cause: "Stores reorder by last month's sales, not by the promotion calendar" },
  { name: "Mindsets", cause: "Buyers see full shelves as waste, not as sales protected" },
]

const iceberg: Scenario = {
  id: "iceberg-grocery-stockouts",
  prompt:
    "Put our stockout problem on an iceberg. Visible: on-shelf availability fell to 91%, and lost sales of $4.2M last quarter. Below the waterline: patterns (stockouts peak the week after each promotion ends), structures (stores reorder by last month's sales, not the promotion calendar) and mindsets (buyers see full shelves as waste, not sales protected).",
  theme: "consulting",
  script: (slide) =>
    insert(slide, {
      surface: "Events",
      symptoms: [{ name: "On-shelf availability down to 91%" }, { name: "$4.2M of sales lost last quarter" }],
      levels,
    }),
  landed: (end) =>
    named(end, "Symptom: On-shelf availability down to 91%") &&
    levels.every(({ name }) => named(end, `Depth: ${name}`)) &&
    named(end, "Waterline"),
  wrong: (slide) =>
    insert(slide, {
      symptoms: [{ name: "On-shelf availability down to 91%" }],
      levels: levels.map(({ name }) => ({ name, cause: "" })),
    }),
  reason: "tool",
}

export const icebergRow = diagramRow(iceberg)
