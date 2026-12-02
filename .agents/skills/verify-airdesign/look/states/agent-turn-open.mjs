import { agentFailure, usage } from "../agent-failure.mjs"

export default agentFailure("agent-turn-open", "/screens/s49-08-editor-errors-agent-turn-open", {
  status: 409,
  json: { ok: false, refusal: "open", usage },
})
