import * as doom from "@airdesign/doom"
import type { DeckId } from "@airdesign/catalog"
import type { DoomRemote } from "./doom-remote.js"
import { offline } from "./doom-reach.js"
import { writtenNodes } from "./open-ask.js"
import type { WatchedRun } from "./watched-runs.js"

export async function runInLog(
  remote: DoomRemote,
  deck: DeckId,
  viewOf: () => doom.Doom,
  run: string,
  hold: (nodes: readonly string[]) => Promise<boolean>,
): Promise<doom.RunEdit[] | "size" | "expired" | undefined> {
  const answer = await remote.run?.({ deck, run })
  if (answer === undefined) return undefined
  if (!answer.ok) {
    if (answer.refusal === "size" || answer.refusal === "expired") return answer.refusal
    throw new Error(answer.refusal)
  }
  if (answer.edits.length === 0) return undefined
  const named = [
    ...writtenNodes([...answer.edits.map((raw) => (raw as { readonly writes?: unknown }).writes), answer.replaced]),
  ]
  const missing = named.filter((node) => !viewOf().nodes.has(node as doom.NodeId))
  if (missing.length > 0 && !(await hold(missing))) return undefined
  const view = viewOf()
  const known = new Map(view.nodes)
  const edits: doom.RunEdit[] = []
  for (const [index, raw] of answer.edits.entries()) {
    const read = doom.readRunEdit(raw, answer.replaced[index], { ...view, nodes: known })
    if (doom.isRefusal(read)) return undefined
    for (const write of read.writes)
      if (write.prop === "type" && !known.has(write.node))
        known.set(write.node, { id: write.node, rev: read.rev, type: write.value } as doom.Node)
    edits.push(read)
  }
  return edits
}

export function runReader(
  remote: DoomRemote,
  deck: DeckId,
  hold: (nodes: readonly string[]) => Promise<boolean>,
  caughtUp: () => Promise<{ readonly ok: boolean }>,
  watched: { readonly get: (run: string) => WatchedRun | undefined },
  reach: () => number,
) {
  return async (run: string, viewOf: () => doom.Doom) => {
    if (!(await caughtUp()).ok) return undefined
    const seen = watched.get(run)
    const recent = seen !== undefined && seen.seen >= reach() ? seen : undefined
    return { started: recent?.started, edits: recent?.edits ?? (await runInLog(remote, deck, viewOf, run, hold)) }
  }
}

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
