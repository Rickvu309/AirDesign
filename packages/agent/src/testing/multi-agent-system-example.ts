import { blockInsert, lineLabels, sampleOf, texts } from "./ai-example-checks.js"
import type { Scenario } from "./suite-architecture.js"

const oneSpecialist = () => sampleOf("multi-agent-system", "elements").filter(({ name }) => name !== "Stock planner")

export const multiAgentSystemScenario: Scenario = {
  id: "architecture-multi-agent-system",
  prompt:
    "Draw our restocking agents on Google Cloud. A Planning lead orchestrator on Vertex AI Agent Engine asks a Demand analyst to forecast sales and a Stock planner to check stock, each in its own lane, over Agent2Agent. Each specialist returns its result to the Planning lead and writes it to a shared Firestore task ledger. Label each handoff with the work or result and how it travels.",
  theme: "technical",
  script: (slide) => blockInsert("multi-agent-system", slide),
  wrong: (slide) =>
    blockInsert("multi-agent-system", slide, {
      elements: oneSpecialist(),
      links: sampleOf("multi-agent-system", "links").filter(
        ({ from, to }) => from !== "Stock planner" && to !== "Stock planner",
      ),
    }),
  landed: (end) =>
    ["Planning lead", "Demand analyst", "Stock planner", "Task ledger"].every((name) =>
      texts(end).some((text) => text.startsWith(name)),
    ) &&
    lineLabels(end).length === 6 &&
    lineLabels(end).filter((label) => label.endsWith("[Agent2Agent]")).length === 4,
  reason: "tool",
}
