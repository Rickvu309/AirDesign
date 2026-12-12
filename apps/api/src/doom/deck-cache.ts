import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { Sql } from "../platform/pool.js"
import type { DeckRole } from "./deck-access.js"
import { withRoom } from "./deck-room.js"
import { openDoom } from "./doom-deck.js"

const bytesHeld = 4 * doom.limits.deckBytes
const replayedEdits = 50

const headSql = `
select s.rev, s.removals, (extract(epoch from s.created) * 1000000)::bigint::text as created, s.runs, s.trashed is not null as trashed, deck.deck_role(s.id, $2) as role,
  (select count(*) from deck.doom_node r where r.deck = s.id)::integer as nodes,
  coalesce(s.size, (select sum(deck.row_bytes(r.node, r.revs)) from deck.doom_node r where r.deck = s.id), 0)::bigint::text as bytes,
  case when $3::integer is not null and s.rev > $3 and $3 >= s.trimmed and s.rev - $3 <= ${String(replayedEdits)} then
    (select jsonb_agg(e.edit || jsonb_build_object('rev', e.rev) order by e.rev)
     from deck.doom_edit e where e.deck = s.id and e.rev > $3)
  end as edits
from deck.doom s where s.id = $1`

type Head = {
  readonly rev: number
  readonly removals: number
  readonly created: string
  readonly runs: unknown
  readonly trashed: boolean
  readonly role: DeckRole | null
  readonly nodes: number
  readonly bytes: string
  readonly edits: readonly unknown[] | null
}

type Held = { readonly fold: doom.Doom; readonly removals: number; readonly created: string; readonly bytes: number }

export type CachedOpen =
  | { readonly ok: true; readonly deck: DeckId; readonly rev: number; readonly fold: doom.Doom }
  | { readonly ok: false; readonly refusal: "deck" | "owner" | "payload" | "large" }

function caughtUp(fold: doom.Doom, edits: readonly unknown[]): doom.Doom | undefined {
  let next = fold
  for (const raw of edits) {
    const read = doom.readLanded(raw, next)
    if (doom.isRefusal(read) || read.rev !== next.rev + 1) return undefined
    const applied = doom.applyEdit(next, read)
    if (doom.isRefusal(applied)) return undefined
    next = applied
  }
  return next
}

export class DeckCache {
  private readonly held = new Map<DeckId, Held>()
  private readonly budget: number
  private kept = 0

  constructor(budget = bytesHeld) {
    this.budget = budget
  }

  async open(db: Sql, deck: DeckId, email: string): Promise<CachedOpen> {
    const was = this.held.get(deck)
    const head = (await db.query<Head>(headSql, [deck, email, was?.fold.rev ?? null])).rows[0]
    if (head === undefined) return { ok: false, refusal: "deck" }
    if (head.role === null) return { ok: false, refusal: "owner" }
    if (head.trashed) return { ok: false, refusal: "deck" }
    if (Number(head.bytes) > doom.limits.deckBytes) return { ok: false, refusal: "large" }
    const same = was !== undefined && was.removals === head.removals && was.created === head.created
    const kept = same ? this.current(was.fold, head) : undefined
    if (kept !== undefined) return this.keep(deck, kept, head)
    return withRoom(Number(head.bytes), async () => {
      const answer = await openDoom(db, { deck, onces: [] }, email)
      if (!answer.ok) return { ok: false, refusal: answer.refusal === "owner" ? "owner" : "deck" } as const
      const fold = doom.readFold(answer.fold)
      if (fold === undefined) return { ok: false, refusal: "payload" } as const
      return this.keep(deck, fold, head)
    })
  }

  private current(fold: doom.Doom, head: Head): doom.Doom | undefined {
    const next = fold.rev === head.rev ? fold : head.edits === null ? undefined : caughtUp(fold, head.edits)
    if (next === undefined || next.rev !== head.rev || next.nodes.size !== head.nodes) return undefined
    const runs = doom.readRuns(head.runs)
    return runs === undefined ? undefined : { ...next, onces: new Map(), runs }
  }

  private keep(deck: DeckId, fold: doom.Doom, head: Head): CachedOpen {
    this.forget(deck)
    const bytes = Number(head.bytes)
    this.held.set(deck, { fold, removals: head.removals, created: head.created, bytes })
    this.kept += bytes
    for (const each of this.held.keys()) {
      if (this.kept <= this.budget || each === deck) break
      this.forget(each)
    }
    return { ok: true, deck, rev: fold.rev, fold }
  }

  private forget(deck: DeckId): void {
    const was = this.held.get(deck)
    if (was === undefined) return
    this.held.delete(deck)
    this.kept -= was.bytes
  }

  get bytes(): number {
    return this.kept
  }
}
