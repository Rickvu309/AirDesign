import type { Sample } from "./fixture-variants.js"

const agent = (name: string, layer: string) => ({ name, layer, type: "Specialist agent", technology: "", does: "" })
const handoffs = (name: string, ask: string, result: string, write: string) => [
  { from: "Planning lead", to: name, says: ask, over: "task" },
  { from: name, to: "Task ledger", says: write, over: "write" },
  { from: name, to: "Planning lead", says: result, over: "result" },
]

export const multiAgentSystemPoster: Sample = {
  size: "poster",
  runtime: "Runs on Vertex AI Agent Engine: Gemini agents, Agent2Agent handoffs, Firestore ledger",
  title: "Planning lead splits restocking across four agents that share one task ledger",
  elements: [
    { name: "Planning lead", layer: "Orchestration", type: "Orchestrator", technology: "", does: "" },
    agent("Demand analyst", "Demand"),
    agent("Stock planner", "Stock"),
    agent("Supplier scout", "Supply"),
    agent("Price checker", "Pricing"),
    { name: "Task ledger", layer: "Shared state", type: "Shared memory", technology: "", does: "" },
  ],
  links: [
    ...handoffs("Demand analyst", "Requests forecast", "Returns forecast", "Writes forecast"),
    ...handoffs("Stock planner", "Requests gaps", "Returns gaps", "Writes gaps"),
    ...handoffs("Supplier scout", "Requests quotes", "Returns quotes", "Writes quotes"),
    ...handoffs("Price checker", "Requests margins", "Returns margins", "Writes margins"),
  ],
}
