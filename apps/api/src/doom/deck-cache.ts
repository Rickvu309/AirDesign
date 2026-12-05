import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { Sql } from "../platform/pool.js"
import type { DeckRole } from "./deck-access.js"
import { openDoom } from "./doom-deck.js"

const nodesHeld = 50_000
const replayedEdits = 50

const headSql = `
select s.rev, s.removals, s.runs, s.trashed is not null as trashed, deck.deck_role(s.id, $2) as role,
  (select count(*) from deck.doom_node r where r.deck = s.id)::integer as nodes,
  case when $3::integer is not null and s.rev > $3 and s.rev - $3 <= ${String(replayedEdits)} then
    (select jsonb_agg(e.edit || jsonb_build_object('rev', e.rev) order by e.rev)
     from deck.doom_edit e where e.deck = s.id and e.rev > $3)
  end as edits
from deck.doom s where s.id = $1`

type Head = {
  readonly rev: number
  readonly removals: number
  readonly runs: unknown
  readonly trashed: boolean
  readonly role: DeckRole | null
  readonly nodes: number
  readonly edits: readonly unknown[] | null
}

type Held = { readonly fold: doom.Doom; readonly removals: number }

export type CachedOpen =
  | { readonly ok: true; readonly deck: DeckId; readonly rev: number; readonly fold: doom.Doom }
  | { readonly ok: false; readonly refusal: "deck" | "owner" | "payload" }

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
  private nodes = 0

  constructor(budget = nodesHeld) {
    this.budget = budget
  }

  async open(db: Sql, deck: DeckId, email: string): Promise<CachedOpen> {
    const was = this.held.get(deck)
    const head = (await db.query<Head>(headSql, [deck, email, was?.fold.rev ?? null])).rows[0]
    if (head === undefined) return { ok: false, refusal: "deck" }
    if (head.role === null) return { ok: false, refusal: "owner" }
    if (head.trashed) return { ok: false, refusal: "deck" }
    const kept = was === undefined || was.removals !== head.removals ? undefined : this.current(was.fold, head)
    if (kept !== undefined) return this.keep(deck, kept, head.removals)
    const answer = await openDoom(db, { deck, onces: [] }, email)
    if (!answer.ok) return { ok: false, refusal: answer.refusal === "owner" ? "owner" : "deck" }
    const fold = doom.readFold(answer.fold)
    if (fold === undefined) return { ok: false, refusal: "payload" }
    return this.keep(deck, fold, head.removals)
  }

  private current(fold: doom.Doom, head: Head): doom.Doom | undefined {
    const next = fold.rev === head.rev ? fold : head.edits === null ? undefined : caughtUp(fold, head.edits)
    if (next === undefined || next.rev !== head.rev || next.nodes.size !== head.nodes) return undefined
    const runs = doom.readRuns(head.runs, next.nodes)
    return runs === undefined ? undefined : { ...next, onces: new Map(), runs }
  }

  private keep(deck: DeckId, fold: doom.Doom, removals: number): CachedOpen {
    this.forget(deck)
    this.held.set(deck, { fold, removals })
    this.nodes += fold.nodes.size
    for (const each of this.held.keys()) {
      if (this.nodes <= this.budget || each === deck) break
      this.forget(each)
    }
    return { ok: true, deck, rev: fold.rev, fold }
  }

  private forget(deck: DeckId): void {
    const was = this.held.get(deck)
    if (was === undefined) return
    this.held.delete(deck)
    this.nodes -= was.fold.nodes.size
  }
}
