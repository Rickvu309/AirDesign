import type { AiraRequest } from "@/aira/aira-target"
import type { AttachmentDetails } from "@/aira/aira-attachments"
import { catalog, projectTools, type AgentOp } from "@airdesign/catalog"
import type { AiraExchange, AiraStep, ToolState } from "@/aira/aira-loop"
import type { WordFix } from "@/aira/aira-word-hops"
import { airaFontIssue, airaOtherStepWords, airaRedoRunWords, airaRefusalWords, airaStepWords } from "@/copy/aira-copy"

export type StepLine = {
  readonly id: string
  readonly text: string
  readonly state: ToolState
  readonly reason?: string
}

export type FailedStep = {
  readonly text: string
  readonly state: "refused" | "stopped"
  readonly reasons: readonly string[]
}

export type ReplyPiece =
  | Extract<AiraStep, { kind: "question" }>
  | { readonly kind: "text"; readonly text: string }
  | Extract<AiraStep, { kind: "review" }>
  | {
      readonly kind: "steps"
      readonly finished: readonly StepLine[]
      readonly failed: readonly FailedStep[]
      readonly running?: StepLine
      readonly fixes?: readonly WordFix[]
    }

const opOf: ReadonlyMap<string, AgentOp> = new Map(projectTools(catalog).map((tool) => [tool.name, tool.op]))

const toldBySummary: ReadonlySet<ToolState> = new Set(["working", "done"])

export function stepLine(name: string, state: ToolState, summary?: string, redo?: true): string | null {
  const op = opOf.get(name)
  const words =
    op === undefined ? airaOtherStepWords : op === "undo_run" && redo === true ? airaRedoRunWords : airaStepWords[op]
  if (words === null) return null
  const told = summary?.trim() ?? ""
  if (told === "" || !toldBySummary.has(state)) return words[state]
  return `${told.charAt(0).toUpperCase()}${told.slice(1)}`
}

const reasonOf: Readonly<Record<string, string>> = airaRefusalWords

function reasonFor(step: Extract<AiraStep, { kind: "tool" }>): string | undefined {
  if (step.state !== "refused" || step.refusal === undefined) return undefined
  if (step.fontIssue !== undefined) return airaFontIssue(step.fontIssue)
  return Object.hasOwn(reasonOf, step.refusal) ? reasonOf[step.refusal] : undefined
}

function failedOf(lines: readonly StepLine[]): readonly FailedStep[] {
  const found = new Map<string, FailedStep>()
  for (const { text, state, reason } of lines) {
    if (state !== "refused" && state !== "stopped") continue
    const before = found.get(text)
    const reasons = before?.reasons ?? []
    found.set(text, {
      text,
      state: before?.state === "refused" ? "refused" : state,
      reasons: reason === undefined || reasons.includes(reason) ? reasons : [...reasons, reason],
    })
  }
  return [...found.values()]
}

function rowsOf(lines: readonly StepLine[], fixes: readonly WordFix[]): readonly ReplyPiece[] {
  if (lines.length === 0) return []
  const running = lines.find((line) => line.state === "working")
  const finished = lines.filter((line) => line.state === "done")
  const fixed = fixes.filter((fix) => finished.some((line) => line.id === fix.step))
  return [
    {
      kind: "steps",
      finished,
      failed: failedOf(lines),
      ...(running === undefined ? {} : { running }),
      ...(fixed.length === 0 ? {} : { fixes: fixed }),
    },
  ]
}

export function replyPieces(steps: readonly AiraStep[], fixes: readonly WordFix[] = []): readonly ReplyPiece[] {
  const pieces: ReplyPiece[] = []
  let group: StepLine[] = []
  for (const step of steps) {
    if (step.kind === "tool") {
      const text = stepLine(step.name, step.state, step.summary, step.redo)
      const reason = reasonFor(step)
      if (text !== null)
        group.push({ id: step.id, text, state: step.state, ...(reason === undefined ? {} : { reason }) })
      continue
    }
    pieces.push(...rowsOf(group, fixes))
    group = []
    if (step.kind === "text" || step.kind === "question" || step.kind === "review") pieces.push(step)
  }
  pieces.push(...rowsOf(group, fixes))
  return pieces
}

type Segment =
  | ({
      readonly from: "user"
      readonly files?: readonly AttachmentDetails[] | undefined
      readonly pickedUp?: true | undefined
    } & AiraRequest)
  | { readonly from: "assistant"; readonly steps: readonly AiraStep[] }

export function segments(exchange: AiraExchange): Segment[] {
  const found: Segment[] = [
    { from: "user", text: exchange.asked, files: exchange.files, target: exchange.target, pickedUp: exchange.pickedUp },
  ]
  for (const step of exchange.steps) {
    const last = found.at(-1)
    if (step.kind === "added") found.push({ from: "user", text: step.text, target: step.target, pickedUp: true })
    else if (last?.from === "assistant") found[found.length - 1] = { from: "assistant", steps: [...last.steps, step] }
    else found.push({ from: "assistant", steps: [step] })
  }
  return found
}

export function remainingSteps(steps: readonly AiraStep[]): readonly AiraStep[] {
  const handled = new Set<string>()
  const landedLater = new Set<string>()
  return steps
    .toReversed()
    .filter((step) => {
      if (step.kind !== "tool") return true
      if (step.state === "done") landedLater.add(step.name)
      for (const frame of step.bakedLayouts ?? []) handled.add(frame)
      const target = step.fontIssue?.target
      if (target === undefined) return step.state !== "refused" || !landedLater.has(step.name)
      if (handled.has(target)) return false
      handled.add(target)
      return true
    })
    .reverse()
}

function lastAttempt(steps: readonly AiraStep[]): readonly AiraStep[] {
  return remainingSteps(steps.slice(steps.findLastIndex((step) => step.kind === "retry") + 1))
}

export function fontRefusal(exchange: AiraExchange) {
  if (exchange.end !== "done" && exchange.end !== "failed") return undefined
  return lastAttempt(exchange.steps).findLast(
    (step): step is Extract<AiraStep, { kind: "tool" }> =>
      step.kind === "tool" && step.state === "refused" && step.fontIssue !== undefined,
  )
}

export function refusedLast(steps: readonly AiraStep[]): boolean {
  return lastAttempt(steps).some((step) => step.kind === "tool" && step.state === "refused")
}
