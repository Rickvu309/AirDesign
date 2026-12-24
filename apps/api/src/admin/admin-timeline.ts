import {
  timelineDays,
  timelineLimit,
  type AdminCreditEntry,
  type AdminTimeline,
  type AdminTimelineEntry,
} from "@airdesign/catalog"

import { airaTurns, type AiraTurnRow } from "../aira/aira-counts.js"
import { editSessions, madeFiles } from "../doom/deck-counts.js"
import { agentChanges } from "../oauth/grant-counts.js"
import type { Sql } from "../platform/pool.js"
import { gathered, pause } from "./gathered.js"

const day = 86_400_000

type AiraOutcome = Extract<AdminTimelineEntry, { kind: "aira" }>["outcome"]

const outcomes = {
  settled: "finished",
  released: "failed",
  dropped: "cut short",
  open: "running",
} satisfies Record<AiraTurnRow["outcome"], AiraOutcome>

export function timelineSince(now: number, lastActive: Date | null): Date {
  const newest = new Date(Math.min(now, lastActive?.getTime() ?? now))
  return new Date(newest.setUTCHours(0, 0, 0, 0) - timelineDays * day)
}

export async function storedEntries(
  deps: { readonly session: Sql; readonly deck: Sql },
  email: string,
  since: Date,
): Promise<AdminTimelineEntry[]> {
  const [turns, edits, files, agents] = await Promise.all([
    airaTurns(deps.session, email, since),
    editSessions(deps.deck, email, since, pause),
    madeFiles(deps.deck, email, since),
    agentChanges(deps.session, email),
  ])
  return [
    ...gathered(
      turns,
      (turn) => ({ at: turn.started.toISOString(), until: (turn.ended ?? turn.started).toISOString() }),
      (a, b) => a.outcome === b.outcome,
    ).map(({ at, until, rows }) => ({
      kind: "aira" as const,
      at,
      until,
      count: rows.length,
      outcome: outcomes[rows[0]?.outcome ?? "open"],
      cost: rows.reduce((sum, turn) => sum + Math.max(0, Number(turn.charged ?? 0)), 0),
    })),
    ...edits.map((session) => {
      const told = {
        at: session.began.toISOString(),
        until: session.ended.toISOString(),
        count: session.count,
        files: session.files,
        ...(session.shared ? { shared: true as const } : {}),
      }
      return session.agent === null
        ? { kind: "edits" as const, ...told }
        : { kind: "agent" as const, ...told, agent: session.agent.slice(0, 120) }
    }),
    ...gathered(
      files,
      (file) => ({ at: file.created.toISOString(), until: file.created.toISOString() }),
      (a, b) => a.product === b.product,
    ).map(({ at, until, rows }) => ({
      kind: "files" as const,
      at,
      until,
      count: rows.length,
      product: rows[0]?.product ?? "deck",
    })),
    ...agents.flatMap(({ name, connected, disconnected }) => {
      const agent = name.slice(0, 120)
      return [
        ...(connected === null ? [] : [{ kind: "connected" as const, at: connected.toISOString(), agent }]),
        ...(disconnected === null ? [] : [{ kind: "disconnected" as const, at: disconnected.toISOString(), agent }]),
      ]
    }),
  ]
}

export function creditEntries(history: readonly AdminCreditEntry[]): AdminTimelineEntry[] {
  return history.map((entry) => ({
    kind: "credits",
    at: entry.at,
    change: entry.kind,
    cents: entry.cents,
    ...(entry.kind === "added" && entry.note !== undefined ? { note: entry.note } : {}),
    ...(entry.kind === "reset" ? {} : { by: entry.by }),
  }))
}

export function timelineOf(
  since: Date,
  now: number,
  signedUp: string | null,
  entries: readonly AdminTimelineEntry[],
): AdminTimeline {
  const from = since.toISOString()
  const newest = entries.filter((entry) => entry.at >= from).sort((a, b) => b.at.localeCompare(a.at))
  const kept = newest.slice(0, timelineLimit - 1)
  const cut = kept.length < newest.length
  return {
    since: cut ? (kept.at(-1)?.at ?? from) : from,
    now: new Date(now).toISOString(),
    cut,
    entries: signedUp === null ? kept : placed(kept, { kind: "signed up", at: signedUp }),
  }
}

function placed(entries: readonly AdminTimelineEntry[], entry: AdminTimelineEntry): AdminTimelineEntry[] {
  const after = entries.findIndex((each) => each.at < entry.at)
  return after === -1 ? [...entries, entry] : entries.toSpliced(after, 0, entry)
}
