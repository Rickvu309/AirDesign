import { limits } from "@airdesign/doom"

const listed = (names: readonly string[]) => new Intl.ListFormat("en", { type: "conjunction" }).format(names)

function opening(layers: readonly string[]): string {
  const named = listed(layers)
  return named.charAt(0).toUpperCase() + named.slice(1)
}

function undoKeptNote(agent: string, kept: readonly string[], later: readonly string[]): string {
  const layers =
    kept.length === 0
      ? ""
      : kept.length === 1
        ? `${opening(kept)} stays because it was changed after ${agent} made it.`
        : `${opening(kept)} stay because they were changed after ${agent} made them.`
  const changes = later.length === 0 ? "" : `Later changes to ${listed(later)} were kept.`
  return [layers, changes].filter(Boolean).join(" ")
}

export type UndoStays = {
  readonly kept: readonly string[]
  readonly later?: readonly string[]
  readonly left: readonly string[]
  readonly waiting: readonly string[]
}

export function undoStaysNote(agent: string, stays: UndoStays): string {
  const { kept, later, left, waiting } = stays
  const leftNote =
    left.length === 0
      ? ""
      : left.length === 1
        ? `${opening(left)} stays where it is, because the place it came from has changed.`
        : `${opening(left)} stay where they are, because the places they came from have changed.`
  const waitingNote =
    waiting.length === 0
      ? ""
      : waiting.length === 1
        ? `${opening(waiting)} can't come back until the frame it was in is back.`
        : `${opening(waiting)} can't come back until the frames they were in are back.`
  return [undoKeptNote(agent, kept, later ?? []), leftNote, waitingNote].filter(Boolean).join(" ")
}

export const redoTooOldNote = `Unable to redo. Redo reaches back ${String(limits.undoDays)} days, and this undo is older.`

export function redoChangedNote(layers: readonly string[]): string {
  const named = layers.length === 0 ? "Something it changed" : opening(layers)
  const verb = layers.length === 1 || layers.length === 0 ? "was" : "were"
  return `Unable to redo. ${named} ${verb} changed after the undo, and redo would overwrite that. Undo that change first, or make the run's change again.`
}
