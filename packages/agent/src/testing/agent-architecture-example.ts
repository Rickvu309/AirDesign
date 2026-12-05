import { blockInsert, icons, lineLabels, sampleOf, texts } from "./ai-example-checks.js"
import type { Scenario } from "./suite-architecture.js"

const twoAgents = () =>
  sampleOf("agent-architecture", "elements").map((part) =>
    part.type === "Model" ? { ...part, name: "Billing agent", type: "Agent" } : part,
  )

export const agentArchitectureScenario: Scenario = {
  id: "architecture-agent-architecture",
  prompt:
    "Draw what our AWS support agent is made of. One Support agent on Bedrock AgentCore decides each next step. Bedrock Guardrails screens customer prompts before they reach it. It asks a Claude reasoning model for the plan, calls an Order lookup tool on AWS Lambda whose order status returns to the same agent, and reads and writes session history in DynamoDB. Label every exchange with what moves and how.",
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
    ["Support agent", "Bedrock Guardrails", "Reasoning model", "Session memory", "Order lookup"].every((name) =>
      texts(end).some((text) => text.startsWith(name)),
    ) &&
    icons(end).includes("aws/lambda") &&
    lineLabels(end).length === 6 &&
    lineLabels(end).includes("Order status result [Lambda]"),
  reason: "tool",
}
