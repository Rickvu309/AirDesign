import { bytesOf, limits } from "@airdesign/doom"
import { answered, hostRefused, refused, told, type Answer } from "./answer.js"
import type { Opened, UndoHost } from "./deck-host.js"

export async function redoDiscardedRun(
  opened: Opened,
  runId: string,
  run: { readonly agent: string; readonly name: string; readonly undone: boolean },
  once: string,
  locked: UndoHost,
): Promise<Answer> {
  const { deck } = opened
  const saved = run.undone ? await locked.redoWrites?.(deck, runId, run.agent) : undefined
  if (saved?.ok === false) return hostRefused(saved)
  if (saved === undefined || saved.writes.length === 0)
    return told(false, {
      ok: false,
      reason: "nothing",
      deck,
      runId,
      note: "Redo is available when Undo only removed untouched blocks.",
    })
  if (saved.writes.some(({ node }) => opened.fold.nodes.has(node))) return refused("stale")
  const edit = {
    once,
    author: { kind: "agent" as const, id: run.agent, run: runId, ...(run.name === "" ? {} : { name: run.name }) },
    writes: saved.writes,
    readBase: opened.fold.rev,
    runUndo: { run: runId, undone: false },
  }
  if (bytesOf(JSON.stringify(edit)) > limits.body) return refused("payload")
  const landed = await locked.edit(deck, edit)
  return landed.ok ? answered("Redone", { ok: true, deck, runId, rev: landed.rev }) : hostRefused(landed)
}
