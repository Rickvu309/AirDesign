import { agentFailure, airaStream, usage } from "../agent-failure.mjs"

export default agentFailure(
  "agent-overloaded",
  "/screens/s49-06-editor-errors-agent-overloaded",
  airaStream({ type: "end", ok: false, refusal: "overloaded", usage }),
)
