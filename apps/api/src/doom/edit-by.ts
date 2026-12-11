import type { AgentKey } from "../oauth/agent-key.js"

const fieldOf = (raw: unknown, key: string): unknown =>
  typeof raw === "object" && raw !== null && Object.hasOwn(raw, key) ? (raw as Record<string, unknown>)[key] : undefined

export class EditBy {
  readonly email: string
  readonly #agent: AgentKey | undefined
  readonly #run: string | undefined

  private constructor(email: string, agent: AgentKey | undefined, run: string | undefined) {
    this.email = email
    this.#agent = agent
    this.#run = run
    Object.freeze(this)
  }

  static byPerson(email: string): EditBy {
    return new EditBy(email, undefined, undefined)
  }

  static byAgent(email: string, agent: AgentKey): EditBy {
    return new EditBy(email, agent, undefined)
  }

  static bySweep(email: string, run: string): EditBy {
    return new EditBy(email, undefined, run)
  }

  static proves(by: EditBy, edit: Readonly<Record<string, unknown>>): boolean {
    if (typeof by !== "object" || by === null || !(#agent in by)) return false
    const author = edit.author
    const kind = fieldOf(author, "kind")
    if (by.#agent === undefined && by.#run === undefined) return kind === "person"
    if (kind !== "agent") return false
    if (by.#agent !== undefined) return fieldOf(author, "id") === by.#agent
    const writes = edit.writes
    return fieldOf(author, "run") === by.#run && edit.phase === "stop" && Array.isArray(writes) && writes.length === 0
  }
}

export const { byPerson, byAgent, bySweep, proves } = EditBy
