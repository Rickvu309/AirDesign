import { createHash } from "node:crypto"
import type { ServerResponse } from "node:http"

import type { Session } from "@airdesign/agent"

type Db = {
  readonly query: (sql: string, values: readonly unknown[]) => Promise<{ readonly rows: readonly unknown[] }>
}

type Seen = { readonly res: ServerResponse } | { readonly answeredAt: number }

const retryWithin = 10 * 60_000

function fingerprint(raw: unknown): string | undefined {
  if (typeof raw !== "object" || raw === null || !("script" in raw) || typeof raw.script !== "string") return undefined
  const deck = "deck" in raw ? raw.deck : undefined
  return createHash("sha256")
    .update(JSON.stringify([deck, raw.script]))
    .digest("base64url")
}

const lostIn = (res: ServerResponse): boolean => res.closed && !res.writableFinished

export class AgentCalls {
  private readonly seen = new Map<string, Seen>()
  private readonly db: Db
  private readonly now: () => number

  constructor(db: Db, now: () => number) {
    this.db = db
    this.now = now
  }

  follow(session: Session, res: ServerResponse): (failed: boolean) => Promise<void> {
    const onces: string[] = []
    session.onceFor = async (raw) => {
      const call = fingerprint(raw)
      if (call === undefined) return session.mint()
      this.forgetAnswered()
      const once = (await this.unanswered(session.agent, call, res)) ?? session.mint()
      this.answerThrough(once, res)
      onces.push(once)
      await this.remember(session.agent, call, once)
      return once
    }
    return async (failed) => {
      if (onces.length === 0) return
      if (!failed && !res.closed) await new Promise<void>((resolve) => res.once("close", () => resolve()))
      const mine = onces.filter((once) => {
        const seen = this.seen.get(once)
        return seen !== undefined && "res" in seen && seen.res === res
      })
      for (const once of mine) this.seen.delete(once)
      if (failed || lostIn(res)) return
      for (const once of mine) this.seen.set(once, { answeredAt: this.now() })
      await this.db.query("delete from deck.agent_call where once = any($1)", [mine]).catch(() => undefined)
    }
  }

  private answerThrough(once: string, res: ServerResponse): void {
    if (res.closed) this.seen.delete(once)
    else this.seen.set(once, { res })
  }

  private forgetAnswered(): void {
    const old = this.now() - retryWithin
    for (const [once, seen] of this.seen) if ("answeredAt" in seen && seen.answeredAt <= old) this.seen.delete(once)
  }

  private async unanswered(agent: string, call: string, res: ServerResponse): Promise<string | undefined> {
    const { rows } = await this.db.query(
      "select once from deck.agent_call where agent = $1 and call = $2 and at > $3 order by at, once",
      [agent, call, new Date(this.now() - retryWithin)],
    )
    const found = (rows as { once: string }[]).find(({ once }) => {
      const seen = this.seen.get(once)
      return seen === undefined || ("res" in seen && seen.res !== res && lostIn(seen.res))
    })
    if (found !== undefined) this.answerThrough(found.once, res)
    return found?.once
  }

  private async remember(agent: string, call: string, once: string): Promise<void> {
    const at = this.now()
    await this.db.query(
      `with old as (
        delete from deck.agent_call where once in (
          select once from deck.agent_call where at <= $5 and once <> $3 for update skip locked
        )
      )
      insert into deck.agent_call (agent, call, once, at) values ($1, $2, $3, $4)
      on conflict (once) do update set at = excluded.at`,
      [agent, call, once, new Date(at), new Date(at - retryWithin)],
    )
  }
}
