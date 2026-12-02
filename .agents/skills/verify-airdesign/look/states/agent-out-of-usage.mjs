import { agentFailure, usage } from "../agent-failure.mjs"

export default agentFailure(
  "agent-out-of-usage",
  "/screens/s49-10-editor-errors-agent-out-of-usage",
  { status: 402, json: { ok: false, refusal: "allowance", usage: { ...usage, used: usage.allowed } } },
  "You've hit this week's limit",
)
