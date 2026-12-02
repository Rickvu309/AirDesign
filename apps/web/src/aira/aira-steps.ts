import type { AiraRequest } from "@/aira/aira-target"
import type { AttachmentDetails } from "@/aira/aira-attachments"
import { catalog, projectTools, type AgentOp } from "@airdesign/catalog"
import type { AiraExchange, AiraStep, ToolState } from "@/aira/aira-loop"
import {
  airaFontIssue,
  airaOtherStepWords,
  airaRedoRunWords,
  airaRefusalWords,
  airaStepWords,
  airaStepsSummary,
} from "@/copy/aira-copy"

export type StepLine = {
  readonly id: string
  readonly text: string
  readonly state: ToolState
  readonly reason?: string
}

export type ReplyPiece =
  | Extract<AiraStep, { kind: "question" }>
  | { readonly kind: "text"; readonly text: string }
  | Extract<AiraStep, { kind: "review" }>
  | {
      readonly kind: "steps"
      readonly title: string
      readonly state: ToolState
      readonly lines: readonly StepLine[]
      readonly reasons: readonly string[]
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

const weight: Readonly<Record<ToolState, number>> = { done: 0, stopped: 1, refused: 2, working: 3 }

function rowOf(lines: readonly StepLine[]): ReplyPiece {
  const said = [...new Set(lines.map((line) => line.text))]
  const state = lines.reduce<ToolState>(
    (worst, line) => (weight[line.state] > weight[worst] ? line.state : worst),
    "done",
  )
  return {
    kind: "steps",
    title: airaStepsSummary(said),
    state,
    lines,
    reasons: [...new Set(lines.flatMap((line) => (line.reason === undefined ? [] : [line.reason])))],
  }
}

function rowsOf(lines: readonly StepLine[]): readonly ReplyPiece[] {
  const settled = lines.filter((line) => line.state !== "working")
  const running = lines.filter((line) => line.state === "working")
  return [...(settled.length === 0 ? [] : [rowOf(settled)]), ...running.map((line) => rowOf([line]))]
}

export function replyPieces(steps: readonly AiraStep[]): readonly ReplyPiece[] {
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
    pieces.push(...rowsOf(group))
    group = []
    if (step.kind === "text" || step.kind === "question" || step.kind === "review") pieces.push(step)
  }
  pieces.push(...rowsOf(group))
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
  return steps
    .toReversed()
    .filter((step) => {
      if (step.kind !== "tool") return true
      for (const frame of step.bakedLayouts ?? []) handled.add(frame)
      const target = step.fontIssue?.target
      if (target === undefined) return true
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
