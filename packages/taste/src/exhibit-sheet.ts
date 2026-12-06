import { blockDefinitions } from "./blocks/index.js"

const slideOwns = new Set(["title", "subtitle", "source"])

export const exhibitShelves: readonly { readonly shelf: string; readonly blocks: readonly string[] }[] = [
  {
    shelf: "Numbers",
    blocks: [
      "bar",
      "column",
      "line",
      "stacked-column",
      "waterfall",
      "composition-bar",
      "slope",
      "scatter",
      "variance-chart",
      "target-against-actual",
      "funnel",
      "table",
      "financial-table",
    ],
  },
  {
    shelf: "Compare",
    blocks: [
      "comparison",
      "benchmark-table",
      "scenario-comparison",
      "options-table",
      "two-by-two",
      "pros-and-cons",
      "before-and-after",
    ],
  },
  {
    shelf: "Plan",
    blocks: [
      "milestones",
      "timeline",
      "roadmap",
      "gantt",
      "process-flow",
      "stage-gate",
      "phases",
      "plan-table",
      "use-of-funds",
    ],
  },
  { shelf: "Decide", blocks: ["recommendation", "decisions-needed", "risk-register", "risk-matrix", "cost-benefit"] },
  {
    shelf: "Explain",
    blocks: [
      "architecture",
      "sequence-diagram",
      "flowchart",
      "org-chart",
      "issue-tree",
      "driver-equation",
      "layers",
      "journey-map",
    ],
  },
  { shelf: "People", blocks: ["customer-quote", "quote-wall", "logo-wall", "team-grid"] },
]

function sample(value: unknown, room = 64): string {
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]"
    const tuple =
      value.length <= 4 &&
      value.some((each) => typeof each !== typeof value[0] || Array.isArray(each) !== Array.isArray(value[0]))
    if (tuple) return `[${value.map((each) => sample(each, 24)).join(", ")}]`
    const first = sample(value[0], room - 6)
    return value.length === 1 ? `[${first}]` : `[${first}, …]`
  }
  if (typeof value === "object" && value !== null)
    return `{ ${Object.entries(value)
      .map(([key, inner]) => `${key}: ${sample(inner, 22)}`)
      .join(", ")} }`
  if (typeof value === "string" && value.includes("\n")) return sample(value.split("\n"), room)
  const text = JSON.stringify(value) ?? "null"
  return text.length <= room ? text : `${text.slice(0, room - 2)}…${text.startsWith('"') ? '"' : ""}`
}

function signature(name: string): string | undefined {
  const definition = blockDefinitions.get(name)
  if (definition === undefined) return undefined
  const fields = Object.entries(definition.props)
    .filter(([key]) => !slideOwns.has(key))
    .map(([key, { default: value }]) =>
      key === "variant" && definition.variants.length > 0
        ? `variant: ${definition.variants.map((each) => JSON.stringify(each)).join(" | ")}`
        : `${key}: ${sample(value)}`,
    )
  return `- \`${name}\`: ${definition.purpose} \`{ ${fields.join(", ")} }\``
}

export function exhibitSheet(): string {
  return exhibitShelves
    .map(({ shelf, blocks }) => [`**${shelf}**`, ...blocks.flatMap((name) => signature(name) ?? [])].join("\n"))
    .join("\n\n")
}
