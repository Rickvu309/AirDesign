import { agentFailure, airaStream } from "../agent-failure.mjs"

const text = "I’ll start with the title."
export default agentFailure(
  "agent-connection-lost",
  "/screens/s49-07-editor-errors-agent-connection-lost",
  airaStream({ type: "text", text }),
  text,
)
