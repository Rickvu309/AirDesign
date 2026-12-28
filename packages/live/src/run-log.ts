import * as doom from "@airdesign/doom"
import type { DeckId } from "@airdesign/catalog"
import type { DoomRemote } from "./doom-remote.js"
import { offline } from "./doom-reach.js"
import { type Presses, wroteFirst } from "./came-from.js"
import { writtenNodes } from "./open-ask.js"
import type { WatchedRun } from "./watched-runs.js"

async function runInLog(
  remote: DoomRemote,
  deck: DeckId,
  viewOf: () => doom.Doom,
  run: string,
  hold: (nodes: readonly string[]) => Promise<boolean>,
): Promise<{ edits: doom.RunEdit[] | "size" | "expired" | undefined; undone?: number | undefined }> {
  const answer = await remote.run?.({ deck, run })
  if (answer === undefined) return { edits: undefined }
  if (!answer.ok) {
    if (answer.refusal === "size" || answer.refusal === "expired") return { edits: answer.refusal }
    throw new Error(answer.refusal)
  }
  if (answer.edits.length === 0) return { edits: undefined }
  const named = [
    ...writtenNodes([...answer.edits.map((raw) => (raw as { readonly writes?: unknown }).writes), answer.replaced]),
  ]
  const missing = named.filter((node) => !viewOf().nodes.has(node as doom.NodeId))
  if (missing.length > 0 && !(await hold(missing))) return { edits: undefined }
  const view = viewOf()
  const known = new Map(view.nodes)
  const edits: doom.RunEdit[] = []
  for (const [index, raw] of answer.edits.entries()) {
    const read = doom.readRunEdit(raw, answer.replaced[index], { ...view, nodes: known })
    if (doom.isRefusal(read)) return { edits: undefined }
    for (const write of read.writes)
      if (write.prop === "type" && !known.has(write.node))
        known.set(write.node, { id: write.node, rev: read.rev, type: write.value } as doom.Node)
    edits.push(read)
  }
  const undone = (answer.undone?.edit as { readonly rev?: unknown } | undefined)?.rev
  return { edits, undone: typeof undone === "number" ? undone : undefined }
}

export function runReader(
  remote: DoomRemote,
  deck: DeckId,
  hold: (nodes: readonly string[]) => Promise<boolean>,
  caughtUp: () => Promise<{ readonly ok: boolean }>,
  watched: {
    readonly recent: (run: string) => WatchedRun | undefined
    readonly undoneAt: (run: string) => number | undefined
  },
) {
  return async (run: string, viewOf: () => doom.Doom) => {
    if (!(await caughtUp()).ok) return undefined
    const recent = watched.recent(run)
    const undone = watched.undoneAt(run)
    if (recent !== undefined) return { started: recent.started, edits: recent.edits, undone }
    const logged = await runInLog(remote, deck, viewOf, run, hold)
    return { started: undefined, edits: logged.edits, undone: undone ?? logged.undone }
  }
}

export type ReadRun = ReturnType<typeof runReader>

export const pastBy = (
  readRun: ReadRun,
  viewOf: () => doom.Doom,
  server: () => doom.Doom,
  presses: Presses,
): doom.PastBy => ({
  read: async (run) => {
    const past = await readRun(run, viewOf).catch(() => undefined)
    if (past?.edits === undefined || typeof past.edits === "string") return undefined
    return { edits: past.edits, undone: server().runs.get(run)?.undone === true ? past.undone : Infinity }
  },
  wroteFirst: (was) => wroteFirst(viewOf(), was, presses),
})

export function runToUndo(
  read: Awaited<ReturnType<ReturnType<typeof runReader>>> | undefined,
  now: doom.Doom,
  run: string,
) {
  if (read === undefined) return offline
  const { edits, started } = read
  if (edits === "size" || edits === "expired") return { ok: false, reason: edits } as const
  if (edits === undefined || edits.length === 0 || now.runs.get(run)?.undone === true)
    return { ok: false, reason: "nothing" } as const
  return { ok: true, edits, started } as const
}

export type UndoneTurnRead =
  | { readonly ok: true; readonly turn: doom.RunTurn }
  | { readonly ok: false; readonly reason: "offline" | "expired" | "unavailable" }

export async function undoneTurnOf(
  remote: DoomRemote,
  deck: DeckId,
  viewOf: () => doom.Doom,
  run: string,
  hold: (nodes: readonly string[]) => Promise<boolean>,
): Promise<UndoneTurnRead> {
  const answer = await remote.run?.({ deck, run }).catch(() => undefined)
  if (answer === undefined) return offline
  if (!answer.ok) return { ok: false, reason: answer.refusal === "expired" ? "expired" : "unavailable" }
  const undone = answer.undone
  if (undone === undefined) return { ok: false, reason: "unavailable" }
  if (undone.expired) return { ok: false, reason: "expired" }
  const created = new Set(
    undone.inserts.flatMap((raw) =>
      ((raw as { readonly writes?: readonly { readonly node?: unknown; readonly prop?: unknown }[] }).writes ?? [])
        .filter((write) => write.prop === "type")
        .map((write) => String(write.node)),
    ),
  )
  const named = [...writtenNodes([(undone.edit as { readonly writes?: unknown }).writes, undone.replaced])]
  const missing = named.filter((node) => !created.has(node) && !viewOf().nodes.has(node as doom.NodeId))
  if (missing.length > 0 && !(await hold(missing).catch(() => false))) return offline
  const turn = doom.readRunTurn(undone, viewOf())
  return doom.isRefusal(turn) ? { ok: false, reason: "unavailable" } : { ok: true, turn }
}
