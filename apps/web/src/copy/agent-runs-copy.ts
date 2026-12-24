import { forEachProduct } from "./product-words.ts"

const listed = (names: readonly string[]) => new Intl.ListFormat("en", { type: "conjunction" }).format(names)

export const agentRunsCopy = {
  title: "Changes by agents",
  someone: "An agent",
  editing: "Editing now",
  undoing: "Undoing",
  redoing: "Redoing",
  undoRefused: "Unable to undo. Something it changed was changed again after its edit.",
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

const plural = new Intl.PluralRules("en")
const listedNames = (names: readonly string[]) => new Intl.ListFormat("en", { type: "conjunction" }).format(names)

export function redoBlocked(layers: readonly string[]): string {
  if (layers.length === 0) return "Unable to redo. Something it changed was changed after the undo."
  const named = listedNames(layers)
  return plural.select(layers.length) === "one"
    ? `Unable to redo. ${named} was changed after the undo.`
    : `Unable to redo. ${named} were changed after the undo.`
}

type RunRead = { readonly from: string | null; readonly template: boolean; readonly readers: number | null }

export function agentRunRead({ from, template, readers }: RunRead): string {
  const where =
    readers === null
      ? "where anyone with the link can see it"
      : plural.select(readers) === "one"
        ? "where 1 other person can see it"
        : `where ${String(readers)} other people can see it`
  if (from === null) return `Read other files earlier, then wrote here, ${where}.`
  return `Read ${template ? "the template " : ""}${from}, then wrote here, ${where}.`
}

type EditingAt = { readonly here: boolean; readonly slide?: number | undefined }
type RunMeta = { readonly slides: number; readonly undone: boolean; readonly ago?: string | undefined }

export const agentRunWords = forEachProduct(({ file, unit, unitsOf }) => ({
  editing: (names: readonly string[], at: EditingAt) => {
    if (names.length > 1) return `${listed(names)} are editing`
    const [name = agentRunsCopy.someone] = names
    if (at.here) return `${name} is editing this ${unit}`
    return at.slide === undefined ? `${name} is editing` : `${name} is editing ${unit} ${String(at.slide)}`
  },
  meta: (run: RunMeta) => {
    const what = run.undone ? "Undone" : run.slides === 0 ? `Changed the ${file}` : `Changed ${unitsOf(run.slides)}`
    return run.ago === undefined ? what : `${what}, ${run.ago}`
  },
}))
