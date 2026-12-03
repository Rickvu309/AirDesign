import { airaAskTool, airaPlanTool, type ReplyBlock, type ToolCall } from "@airdesign/catalog"
import type { AiraStep } from "@/aira/aira-loop"
import { namedNodes } from "@/aira/aira-word-hops"

type ToolStep = Extract<AiraStep, { kind: "tool" }>

const summaryLength = 80

export function stepSummary(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined
  const summary = raw.trim()
  return summary === "" || summary.length > summaryLength ? undefined : summary
}

export function calledSteps(steps: readonly AiraStep[], content: readonly ReplyBlock[]): readonly AiraStep[] {
  const calls = content.filter(
    (block): block is ToolCall =>
      block.type === "tool_use" && block.name !== airaPlanTool.name && block.name !== airaAskTool.name,
  )
  const summaries = new Map(calls.map((block) => [block.id, stepSummary(block.input.summary)]))
  const named = new Map(calls.map((block) => [block.id, namedNodes(block.input)]))
  const redos = new Set(
    calls.filter((block) => block.name === "airdesign_undo_run" && block.input.redo === true).map((block) => block.id),
  )
  const labelled = (step: ToolStep): ToolStep => {
    const summary = summaries.get(step.id)
    const redo = redos.has(step.id)
    const nodes = named.get(step.id) ?? []
    if (summary === undefined && !redo && nodes.length === 0) return step
    return {
      ...step,
      ...(summary === undefined ? {} : { summary }),
      ...(redo ? { redo: true } : {}),
      ...(nodes.length === 0 ? {} : { named: nodes }),
    }
  }
  const shown = new Set(steps.flatMap((step) => (step.kind === "tool" ? [step.id] : [])))
  const missing = calls
    .filter((block) => !shown.has(block.id))
    .map((block) => labelled({ kind: "tool", id: block.id, name: block.name, state: "working" }))
  return [...steps.map((step) => (step.kind === "tool" ? labelled(step) : step)), ...missing]
}
