import { filesDir, fs, nodePath } from "../variables/index.js"
import type { Sheet } from "./cards.js"
import { answerIssues, type ImageDiff, imageHash, validImageDiff } from "./verdict-evidence.js"

export type Answer = { readonly answer: "yes" | "no" | "n/a"; readonly evidence: string }
export type Retirement = {
  readonly style: string
  readonly rule: string
  readonly reasons: readonly string[]
  readonly settledBy: readonly string[]
}
type Judgment = {
  readonly retired?: readonly Retirement[]
  readonly renamed?: { readonly from: string; readonly to: string; readonly reason: string }
  readonly definition: string
  readonly checklist: string
  readonly images?: Readonly<Record<string, string>>
  readonly imageDiffs?: Readonly<Record<string, ImageDiff>>
  readonly date: string
  readonly answers: Readonly<Record<string, Readonly<Record<string, Answer>>>>
}
export type Decision = {
  readonly decidedBy: "majority"
  readonly judges: readonly string[]
  readonly reason: string
}
export type Verdict = Judgment & {
  readonly block: string
  readonly decisions?: Readonly<Record<string, Decision>>
  readonly format?: string
  readonly variant?: string
  readonly judge: { readonly vendor: string; readonly model: string }
  readonly history?: readonly Judgment[]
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

const decides = (verdict: Verdict, rule: string) => Object.hasOwn(verdict.decisions ?? {}, rule)

const vendorsOf = (verdicts: readonly Verdict[]) => new Set(verdicts.map(({ judge }) => judge.vendor))
const named = (verdicts: readonly Verdict[]) => verdicts.map(({ judge }) => judge.model).join(", ")

export const answerCounts = () => ({ yes: 0, no: 0, "n/a": 0 })
type Counts = ReturnType<typeof answerCounts>

const countAnswer = (counts: Counts, answer: Answer | undefined) => {
  if (answer?.answer === "yes" || answer?.answer === "no" || answer?.answer === "n/a") counts[answer.answer]++
}

export function auditSheet(sheet: Sheet, filed: readonly Filed[]) {
  const matching = filed.filter(
    ({ verdict }) =>
      verdict.block === sheet.block &&
      (verdict.format ?? "wide") === sheet.format &&
      (verdict.variant === sheet.variant || (verdict.variant === undefined && sheet.defaultSample)),
  )
  const staleReason = ({ verdict }: Filed) =>
    verdict.definition !== sheet.definition || verdict.checklist !== sheet.checklist
  const stale = matching.filter(staleReason)
  const current = matching.filter((entry) => !staleReason(entry))
  const pairs = sheet.rules.flatMap((rule) => {
    const given = matching
      .filter(({ verdict }) => decides(verdict, rule.id) || verdict.decisions === undefined)
      .map((entry) => {
        const { verdict } = entry
        const answerAt = (style: string) => verdict.answers[style]?.[rule.id]
        return { ...entry, stale: staleReason(entry), answerAt, issues: answerIssues(sheet, rule, answerAt) }
      })
    const splitAt = (style: string) => {
      const answers = given
        .filter(({ verdict }) => verdict.decisions === undefined)
        .map(({ answerAt }) => answerAt(style)?.answer)
      return new Set(answers.filter((answer) => answer !== undefined)).size > 1
    }
    return sheet.styles.map((style, index) => {
      const counts = answerCounts()
      const currentCounts = answerCounts()
      const answering = given.filter(({ answerAt }) => answerAt(style) !== undefined)
      const faults = answering.map(({ file, verdict, stale, answerAt, issues }) => {
        const answer = answerAt(style)
        countAnswer(counts, answer)
        const reasons = [
          ...(issues[index] ?? []),
          ...(decides(verdict, rule.id) && !splitAt(style) ? ["decision-without-split"] : []),
          ...(stale ? ["stale-checklist-or-drawing"] : []),
          ...(imageHash(verdict.images?.[style]) ? [] : ["missing-image-hash"]),
          ...(Object.hasOwn(verdict.imageDiffs ?? {}, style) &&
          !validImageDiff(verdict.imageDiffs?.[style], verdict.images?.[style])
            ? ["invalid-image-diff"]
            : []),
        ]
        if (reasons.length === 0) countAnswer(currentCounts, answer)
        return { file, verdict, reasons, answer }
      })
      const valid = faults.filter(({ reasons }) => reasons.length === 0)
      const yes = valid.filter(({ answer }) => answer?.answer === "yes").map(({ verdict }) => verdict)
      const na = valid.filter(({ answer }) => answer?.answer === "n/a").map(({ verdict }) => verdict)
      const no = valid.filter(({ answer }) => answer?.answer === "no")
      const agrees =
        (vendorsOf(yes).size >= 2 && yes.length > no.length) || (vendorsOf(na).size >= 2 && na.length > no.length)
      const reasons = new Set(faults.flatMap(({ reasons }) => reasons))
      if (!agrees) reasons.add("no-agreement")
      if (reasons.size > 0 && counts.no === 0) {
        if (counts.yes === 1 && counts["n/a"] === 1) reasons.add("one-yes-one-na")
        if (counts.yes === 0 && counts["n/a"] === 2) reasons.add("two-na")
      }
      const vendors = vendorsOf(valid.map(({ verdict }) => verdict))
      const anthropicModels = (list: readonly Verdict[]) =>
        list.every(({ judge }) => judge.vendor === "anthropic") ? new Set(list.map(({ judge }) => judge.model)).size : 0
      const provisional =
        !agrees &&
        ((yes.length === valid.length && anthropicModels(yes) >= 2) ||
          (na.length === valid.length && anthropicModels(na) >= 2))
      return {
        style,
        rule: rule.id,
        counts,
        currentCounts,
        faults,
        valid,
        vendors,
        agrees,
        provisional,
        yes,
        no,
        reasons: [...reasons],
      }
    })
  })
  return { current, stale, pairs }
}

export function standing(sheet: Sheet, filed: readonly Filed[]): readonly string[] {
  const { current, stale, pairs } = auditSheet(sheet, filed)
  const problems = stale.map(
    ({ file, verdict }) =>
      `${file} is stale: the block's drawing or its checklist changed after ${verdict.judge.model} judged it. Judge it again and replace the file.`,
  )
  const currentVerdicts = current.map(({ verdict }) => verdict).filter(({ decisions }) => decisions === undefined)
  if (vendorsOf(currentVerdicts).size < 2)
    problems.push(
      `${sheet.block}${sheet.variant === undefined ? "" : ` (${sheet.variant})`} needs current verdicts from judges of two vendors; it has ${named(currentVerdicts) || "none"}.`,
    )
  for (const { style, rule, faults, valid, vendors, agrees, yes, no } of pairs) {
    for (const { verdict, reasons } of faults) {
      const local = reasons.filter((reason) => reason !== "stale-checklist-or-drawing")
      if (local.length > 0 && !reasons.includes("stale-checklist-or-drawing"))
        problems.push(`${verdict.judge.model} in ${style} for ${rule}: ${local.join(", ")}.`)
    }
    if (agrees || vendorsOf(currentVerdicts).size < 2 || faults.some(({ reasons }) => reasons.length > 0)) continue
    if (vendors.size < 2) {
      problems.push(
        `${rule} in ${style} needs valid answers from two vendors; it has ${named(valid.map(({ verdict }) => verdict)) || "none"}.`,
      )
      continue
    }
    const why = no.map(({ verdict, answer }) => `${verdict.judge.model}: ${answer?.evidence ?? ""}`).join("; ")
    problems.push(
      yes.length === no.length
        ? `${rule} in ${style} is split (${why}). Add a verdict from a third judge.`
        : no.length > yes.length
          ? `${rule} fails in ${style} (${why}).`
          : `${rule} in ${style} lacks yes answers from two vendors (${why}).`,
    )
  }
  return problems
}

export function retireSettled(sheet: Sheet, filed: readonly Filed[], date: string) {
  const log: (Retirement & { readonly file: string; readonly judge: string })[] = []
  for (const { style, rule, agrees, valid, faults } of auditSheet(sheet, filed).pairs) {
    if (!agrees) continue
    const settledBy = valid.map(({ verdict }) => verdict.judge.model)
    for (const { file, verdict, reasons } of faults)
      if (reasons.length > 0 && !reasons.includes("stale-checklist-or-drawing"))
        log.push({ file, judge: verdict.judge.model, style, rule, reasons, settledBy })
  }
  const updated = filed.map((entry) => {
    const mine = log.filter(({ file }) => file === entry.file)
    if (mine.length === 0) return entry
    const { verdict } = entry
    const answers: Record<string, Record<string, Answer>> = Object.fromEntries(
      Object.entries(verdict.answers).map(([style, byRule]) => [style, { ...byRule }]),
    )
    const moved: Record<string, Record<string, Answer>> = {}
    for (const { style, rule } of mine) {
      const answer = answers[style]?.[rule]
      if (answer === undefined) continue
      ;(moved[style] ??= {})[rule] = answer
      delete answers[style]?.[rule]
    }
    const retired: Judgment = {
      definition: verdict.definition,
      checklist: verdict.checklist,
      ...(verdict.images === undefined ? {} : { images: verdict.images }),
      date,
      answers: moved,
      retired: mine.map(({ style, rule, reasons, settledBy }) => ({ style, rule, reasons, settledBy })),
    }
    return { ...entry, verdict: { ...verdict, answers, history: [...(verdict.history ?? []), retired] } }
  })
  return { filed: updated, log }
}
