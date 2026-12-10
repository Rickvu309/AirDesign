import { byAgent, byPerson, type EditBy } from "../doom/doom-deck.js"
import type { AgentKey } from "../oauth/agent-key.js"

export const standIn = (email: string, author: { readonly kind: string; readonly id: string }): EditBy =>
  author.kind === "agent" ? byAgent(email, author.id as AgentKey) : byPerson(email)
