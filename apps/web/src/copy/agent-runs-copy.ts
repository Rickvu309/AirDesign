const listed = (names: readonly string[]) => new Intl.ListFormat("en", { type: "conjunction" }).format(names)

export const agentRunsCopy = {
  title: "Changes by agents",
  someone: "An agent",
  editing: "Editing now",
  undoing: "Undoing",
  redoing: "Redoing",
  undoRefused: "Unable to undo. Something it changed was changed again after its edit.",
  nothingLeft: "Unable to undo. Everything it changed was changed or deleted since.",
  undoFailed: "Unable to undo. Check your connection and try again.",
  redoFailed: "Unable to redo. Check your connection and try again.",
  redoTooOld: (days: number) => `Unable to redo. Redo reaches back ${String(days)} days, and this undo is older.`,
  redoUnavailable: "This undo was made before redo could bring a run back.",
  undoTooLarge: "Unable to undo. This run made too many changes.",
  undoTooOld: (days: number) => `Unable to undo. Undo reaches back ${String(days)} days, and these changes are older.`,
} as const

export function agentShownName(name: string): string {
  return name === "" ? agentRunsCopy.someone : name
}

type EditingAt = { readonly here: boolean; readonly slide?: number | undefined }

export function agentEditingMark(names: readonly string[], at: EditingAt): string {
  if (names.length > 1) return `${listed(names)} are editing`
  const [name = agentRunsCopy.someone] = names
  if (at.here) return `${name} is editing this slide`
  return at.slide === undefined ? `${name} is editing` : `${name} is editing slide ${String(at.slide)}`
}

const plural = new Intl.PluralRules("en")
const listedNames = (names: readonly string[]) => new Intl.ListFormat("en", { type: "conjunction" }).format(names)

export function agentRunMeta(run: {
  readonly slides: number
  readonly undone: boolean
  readonly ago?: string | undefined
}): string {
  const what = run.undone
    ? "Undone"
    : run.slides === 0
      ? "Changed the deck"
      : plural.select(run.slides) === "one"
        ? "Changed 1 slide"
        : `Changed ${String(run.slides)} slides`
  return run.ago === undefined ? what : `${what}, ${run.ago}`
}

export function redoBlocked(layers: readonly string[]): string {
  if (layers.length === 0)
    return "Unable to redo. Something it changed was changed after the undo. Undo that change first."
  const named = listedNames(layers)
  return plural.select(layers.length) === "one"
    ? `Unable to redo. ${named} was changed after the undo. Undo that change first.`
    : `Unable to redo. ${named} were changed after the undo. Undo those changes first.`
}
