import { redoChangedNote, redoTooOldNote } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { variablesOf } from "@airdesign/taste"
import { answered, doomRefused, hostRefused, told, type Answer } from "./answer.js"
import type { Opened, UndoHost } from "./deck-host.js"

const estimate = doom.measureWith({})

export async function redoRun(
  opened: Opened,
  runId: string,
  run: { readonly agent: string; readonly name: string; readonly undone: boolean },
  once: string,
  locked: UndoHost,
  names: (ids: readonly doom.NodeId[]) => readonly string[],
): Promise<Answer> {
  const { deck } = opened
  const nothing = (note: string) => told(false, { ok: false, reason: "nothing", deck, runId, note })
  if (!run.undone) return nothing("Nothing to redo. This run is not undone.")
  const logged = await locked.run(deck, runId)
  if (!logged.ok) return logged.refusal === "expired" ? nothing(redoTooOldNote) : hostRefused(logged)
  if (logged.undone === undefined)
    return nothing("Unable to redo. This undo was saved before redo could bring it back.")
  if (logged.undone.expired) return nothing(redoTooOldNote)
  const turn = doom.readRunTurn(logged.undone, opened.fold)
  if (doom.isRefusal(turn)) return doomRefused(turn)
  const redone = doom.redoRun(opened.fold, turn, {
    author: { kind: "agent", id: run.agent, run: runId, ...(run.name === "" ? {} : { name: run.name }) },
    once,
    measure: estimate,
    owned: new Set(),
    runUndo: { run: runId, undone: false },
    variables: variablesOf,
  })
  if ("changed" in redone)
    return told(false, {
      ok: false,
      reason: "changed",
      deck,
      runId,
      changed: redone.changed,
      note: redoChangedNote(names(redone.changed)),
    })
  if (doom.isRefusal(redone)) return doomRefused(redone)
  const landed = await locked.edit(deck, redone.edit)
  return landed.ok ? answered("Redone", { ok: true, deck, runId, rev: landed.rev }) : hostRefused(landed)
}
