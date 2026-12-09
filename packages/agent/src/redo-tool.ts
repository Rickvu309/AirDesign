import * as doom from "@airdesign/doom"
import { variablesOf } from "@airdesign/taste"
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
  const asked = {
    once,
    author: { kind: "agent" as const, id: run.agent, run: runId, ...(run.name === "" ? {} : { name: run.name }) },
    writes: saved.writes,
    readBase: opened.fold.rev,
    runUndo: { run: runId, undone: false },
  }
  const edit = { ...asked, writes: inLook(opened.fold, asked) }
  if (doom.bytesOf(JSON.stringify(edit)) > doom.limits.body) return refused("payload")
  const landed = await locked.edit(deck, edit)
  return landed.ok ? answered("Redone", { ok: true, deck, runId, rev: landed.rev }) : hostRefused(landed)
}

function inLook(fold: doom.Doom, edit: doom.Edit): readonly doom.Write[] {
  const after = doom.applyEdit(fold, { ...edit, rev: doom.rev(fold.rev + 1) })
  if (doom.isRefusal(after)) return edit.writes
  const nodes = new Set(edit.writes.map(({ node }) => node))
  const healed = new Map<string, unknown>(
    doom
      .healWrites(after, variablesOf, nodes)
      .flatMap((write) => (write.prop === "bound" ? [] : [[`${write.node} ${write.prop}`, write.value] as const])),
  )
  return edit.writes.map((write) => {
    const key = `${write.node} ${write.prop}`
    return healed.has(key) ? { ...write, value: healed.get(key) } : write
  })
}
