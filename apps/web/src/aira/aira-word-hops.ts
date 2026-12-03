import type { ToolAnswer } from "@airdesign/catalog"
import type { AiraStep } from "@/aira/aira-chat"
import { fieldsOf } from "@/lib/fields-of"

const nodeIds = /(?<![a-z0-9])[a-z0-9]{1,16}:[0-9]{1,12}(?![0-9])/g
const problemsListedAtMost = 10
const landedLead = "Landed as one undo step."
const layoutUnknown = "unknown"

export function namedNodes(input: unknown): readonly string[] {
  const script = fieldsOf(input)?.script
  return typeof script === "string" ? [...new Set(script.match(nodeIds))] : []
}

function answerFields(answer: ToolAnswer): Readonly<Record<string, unknown>> | undefined {
  const texts =
    typeof answer.content === "string"
      ? [answer.content]
      : answer.content.flatMap((block) => (block.type === "text" ? [block.text] : []))
  for (const text of texts) {
    try {
      const fields = fieldsOf(JSON.parse(text))
      if (fields !== undefined) return fields
    } catch {
      continue
    }
  }
  return undefined
}

export type WordReport = { readonly lone?: readonly string[]; readonly cleared?: readonly string[] }

export function wordReport(answer: ToolAnswer, named: readonly string[]): WordReport {
  const fields = answerFields(answer)
  const problems = Array.isArray(fields?.problems) ? fields.problems.map(fieldsOf) : []
  const lone = [
    ...new Set(
      problems.flatMap((problem) =>
        problem?.code === "lone-word" && typeof problem.node === "string" ? [problem.node] : [],
      ),
    ),
  ]
  const note = typeof fields?.note === "string" ? fields.note : ""
  const measured =
    fields?.ok === true &&
    note.startsWith(landedLead) &&
    !note.includes(layoutUnknown) &&
    problems.length < problemsListedAtMost
  const cleared = measured ? named.filter((node) => !lone.includes(node)) : []
  return { ...(lone.length === 0 ? {} : { lone }), ...(cleared.length === 0 ? {} : { cleared }) }
}

export type WordFix = { readonly node: string; readonly step: string }

export function wordFixes(steps: readonly AiraStep[]): readonly WordFix[] {
  const reported = new Set<string>()
  const fixed = new Map<string, string>()
  for (const step of steps) {
    if (step.kind !== "tool" || step.state !== "done") continue
    for (const node of step.cleared ?? []) {
      if (!reported.delete(node)) continue
      fixed.delete(node)
      fixed.set(node, step.id)
    }
    for (const node of step.lone ?? []) {
      reported.add(node)
      fixed.delete(node)
    }
  }
  return [...fixed].map(([node, step]) => ({ node, step }))
}

export function latestFixes(steps: readonly AiraStep[], fixes: readonly WordFix[]): readonly string[] {
  const latest = steps.findLast((step) => step.kind === "tool" && step.state === "done")
  return fixes.flatMap(({ node, step }) => (latest?.kind === "tool" && latest.id === step ? [node] : []))
}

export type HoppedWord = { readonly before: string; readonly word: string; readonly cut: boolean }

export const cutMark = "… "

export function hoppedWord(
  text: string | undefined,
  fits: (line: string) => boolean = () => true,
): HoppedWord | undefined {
  const line = text?.trim() ?? ""
  if (line.includes("\n")) return undefined
  const words = line.split(/\s+/).filter((word) => word !== "")
  const word = words.at(-1)
  if (word === undefined || words.length < 2) return undefined
  const before = words.slice(0, -1)
  for (let dropped = 0; ; dropped += 1) {
    const kept = before.slice(dropped)
    const cut = dropped > 0
    if (kept.length === 1 || fits(`${cut ? cutMark : ""}${[...kept, word].join(" ")}`))
      return { before: kept.join(" "), word, cut }
  }
}
