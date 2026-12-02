import { filesDir, fs, nodePath } from "../package-files.js"
import type { Sheet } from "./cards.js"

export type Answer = { readonly answer: "yes" | "no" | "n/a"; readonly evidence: string }
export type Verdict = {
  readonly block: string
  readonly format?: string
  readonly variant?: string
  readonly definition: string
  readonly checklist: string
  readonly judge: { readonly vendor: string; readonly model: string }
  readonly date: string
  readonly answers: Readonly<Record<string, Readonly<Record<string, Answer>>>>
}
export type Filed = { readonly file: string; readonly verdict: Verdict }

const verdictsDir = () => nodePath().join(filesDir(), "verdicts")

export function verdictsOf(name: string, dir = verdictsDir()): readonly Filed[] {
  const folder = nodePath().join(dir, name)
  if (!fs().existsSync(folder)) return []
  return fs()
    .readdirSync(folder)
    .filter((file) => file.endsWith(".json"))
    .sort()
    .map((file) => ({
      file: `${name}/${file}`,
      verdict: JSON.parse(fs().readFileSync(nodePath().join(folder, file), "utf8")) as Verdict,
    }))
}

const vendorsOf = (verdicts: readonly Verdict[]) => new Set(verdicts.map(({ judge }) => judge.vendor))
const named = (verdicts: readonly Verdict[]) => verdicts.map(({ judge }) => judge.model).join(", ")

export function standing(sheet: Sheet, filed: readonly Filed[]): readonly string[] {
  const matching = filed.filter(
    ({ verdict }) =>
      verdict.block === sheet.block &&
      (verdict.format ?? "wide") === sheet.format &&
      (verdict.variant === sheet.variant || (verdict.variant === undefined && sheet.defaultSample)),
  )
  const stale = matching.filter(
    ({ verdict }) => verdict.definition !== sheet.definition || verdict.checklist !== sheet.checklist,
  )
  const current = matching.filter((each) => !stale.includes(each)).map(({ verdict }) => verdict)
  const problems = stale.map(
    ({ file, verdict }) =>
      `${file} is stale: the block's drawing or its checklist changed after ${verdict.judge.model} judged it. Judge it again and replace the file.`,
  )
  if (vendorsOf(current).size < 2)
    return [
      ...problems,
      `${sheet.block}${sheet.variant === undefined ? "" : ` (${sheet.variant})`} needs current verdicts from judges of two vendors; it has ${named(current) || "none"}.`,
    ]
  for (const style of sheet.styles)
    for (const { id, variants } of sheet.rules) {
      const given = current.map((verdict) => ({ verdict, answer: verdict.answers[style]?.[id] }))
      const required =
        sheet.variant !== undefined &&
        (variants?.includes(sheet.variant) || variants?.includes(`${sheet.block}/${sheet.variant}`))
      const missing = given.filter(
        ({ answer }) => answer?.answer !== "yes" && answer?.answer !== "no" && (required || answer?.answer !== "n/a"),
      )
      if (missing.length > 0) {
        problems.push(`${named(missing.map(({ verdict }) => verdict))} gave no yes or no to ${id} in ${style}.`)
        continue
      }
      const yes = given.filter(({ answer }) => answer?.answer !== "no").map(({ verdict }) => verdict)
      const no = given.filter(({ answer }) => answer?.answer === "no")
      const why = no.map(({ verdict, answer }) => `${verdict.judge.model}: ${answer?.evidence ?? ""}`).join("; ")
      if (vendorsOf(yes).size >= 2 && yes.length > no.length) continue
      problems.push(
        yes.length === no.length
          ? `${id} in ${style} is split (${why}). Add a verdict from a third judge.`
          : no.length > yes.length
            ? `${id} fails in ${style} (${why}).`
            : `${id} in ${style} has a yes from one vendor only (${why}).`,
      )
    }
  return problems
}
