import type { Sample } from "../../../../testing/fixture.js"

const agent = (name: string, layer: string, does: string) => ({
  name,
  layer,
  type: "Specialist agent",
  technology: "",
  does,
  icon: "gcp/vertex-ai",
})
const handoffs = (name: string, ask: string, result: string, write: string) => [
  { from: "Planning lead", to: name, says: ask, over: "task" },
  { from: name, to: "Task ledger", says: write, over: "" },
  { from: name, to: "Planning lead", says: result, over: "result" },
]

export const multiAgentSystemPoster: Sample = {
  size: "poster",
  title: "Four agents write their results to one task ledger",
  runtime: "Every agent runs on Vertex AI",
  path: ["Demand analyst", "Stock planner", "Supplier scout", "Price checker", "Task ledger"],
  elements: [
    {
      name: "Planning lead",
      layer: "Orchestration",
      type: "Orchestrator",
      technology: "",
      does: "Splits restocking work",
      icon: "gcp/vertex-ai",
    },
    agent("Demand analyst", "Demand", "Builds the sales forecast"),
    agent("Stock planner", "Stock", "Finds stock gaps"),
    agent("Supplier scout", "Supply", "Quotes new suppliers"),
    agent("Price checker", "Pricing", "Checks price margins"),
    {
      name: "Task ledger",
      layer: "Shared state",
      type: "Shared memory",
      technology: "Firestore",
      does: "Holds every result",
      icon: "gcp/firestore",
    },
  ],
  links: [
    ...handoffs("Demand analyst", "Requests forecast", "Returns forecast", "Writes forecast"),
    ...handoffs("Stock planner", "Requests gaps", "Returns gaps", "Writes gaps"),
    ...handoffs("Supplier scout", "Requests quotes", "Returns quotes", "Writes quotes"),
    ...handoffs("Price checker", "Requests margins", "Returns margins", "Writes margins"),
  ],
}
