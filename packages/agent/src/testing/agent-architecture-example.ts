import { blockInsert, lineLabels, sampleOf, texts } from "./ai-example-checks.js"
import type { Scenario } from "./suite-architecture.js"

const twoAgents = () =>
  sampleOf("agent-architecture", "elements").map((part) =>
    part.type === "Model" ? { ...part, name: "Billing agent", type: "Agent" } : part,
  )

export const agentArchitectureScenario: Scenario = {
  id: "architecture-agent-architecture",
  prompt:
    "Draw what our AWS support agent is made of. Customers write in a Support chat widget, and each prompt goes to a Content filter on Bedrock Guardrails before it reaches the agent. One Support agent on Bedrock AgentCore decides each next step. It asks a Claude reasoning model for the plan, calls an Order lookup tool on AWS Lambda whose order status returns to the same agent, and reads and writes session history in DynamoDB. Label every exchange with what moves and how.",
  theme: "technical",
  script: (slide) => blockInsert("agent-architecture", slide),
  wrong: (slide) =>
    blockInsert("agent-architecture", slide, {
      elements: twoAgents(),
      links: sampleOf("agent-architecture", "links").map((link) =>
        link.to === "Reasoning model" ? { ...link, to: "Billing agent" } : link,
      ),
    }),
  landed: (end) =>
    ["Support chat", "Support agent", "Content filter", "Reasoning model", "Session memory", "Order lookup"].every(
      (name) => texts(end).some((text) => text.includes(name)),
    ) &&
    texts(end).some((text) => text.includes("AWS Lambda")) &&
    lineLabels(end).length === 7 &&
    lineLabels(end).some((label) => label.replaceAll("\n", " ") === "Return status tool result"),
  reason: "landed",
}
