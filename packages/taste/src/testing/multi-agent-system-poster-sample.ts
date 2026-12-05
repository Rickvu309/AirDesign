import type { Sample } from "./fixture-variants.js"

const agent = (name: string, layer: string) => ({ name, layer, type: "Agent", technology: "Gemini", does: "" })
const handoffs = (name: string, ask: string, result: string, write: string) => [
  { from: "Planning lead", to: name, says: ask, over: "Agent2Agent" },
  { from: name, to: "Task ledger", says: write, over: "Firestore" },
  { from: name, to: "Planning lead", says: result, over: "Agent2Agent" },
]

export const multiAgentSystemPoster: Sample = {
  size: "poster",
  title: "Planning lead splits restocking across four agents that share one task ledger",
  elements: [
    { name: "Planning lead", layer: "Orchestration", type: "Orchestrator", technology: "Agent Engine", does: "" },
    agent("Demand analyst", "Demand"),
    agent("Stock planner", "Stock"),
    agent("Supplier scout", "Supply"),
    agent("Price checker", "Pricing"),
    { name: "Task ledger", layer: "Shared state", type: "Shared memory", technology: "Firestore", does: "" },
  ],
  links: [
    ...handoffs("Demand analyst", "Requests forecast", "Returns forecast", "Writes forecast"),
    ...handoffs("Stock planner", "Requests gaps", "Returns gaps", "Writes gaps"),
    ...handoffs("Supplier scout", "Requests quotes", "Returns quotes", "Writes quotes"),
    ...handoffs("Price checker", "Requests margins", "Returns margins", "Writes margins"),
  ],
}
