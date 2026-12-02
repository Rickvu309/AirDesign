import { agentFailure, airaStream, usage } from "../agent-failure.mjs"

export default agentFailure(
  "agent-cut-off",
  "/screens/s49-09-editor-errors-agent-cut-off",
  airaStream({ type: "end", ok: true, stop: "max_tokens", content: [], usage }),
)
