import type { FontIssue } from "@/aira/aira-answers"
import { calledSteps, hasStep } from "@/aira/aira-called-steps"
import type { AiraChat, AiraEvent, AiraExchange, AiraStep, OtherFile, ToolState } from "@/aira/aira-loop"

export function withRun(runs: readonly string[], run: string | undefined): readonly string[] {
  return run === undefined || runs.includes(run) ? runs : [...runs, run]
}

function withOther(others: readonly OtherFile[] | undefined, other: OtherFile): readonly OtherFile[] {
  return [...(others ?? []).filter(({ run }) => run !== other.run), other]
}

function changeLast(chat: AiraChat, change: (exchange: AiraExchange) => AiraExchange): AiraChat {
  const last = chat.exchanges.at(-1)
  if (last === undefined) return chat
  return { ...chat, exchanges: [...chat.exchanges.slice(0, -1), change(last)] }
}

function said(steps: readonly AiraStep[], text: string, fresh: boolean): readonly AiraStep[] {
  const last = steps.at(-1)
  if (fresh || last?.kind !== "text") return [...steps, { kind: "text", text }]
  return [...steps.slice(0, -1), { kind: "text", text: `${last.text}${text}` }]
}

function settled(
  steps: readonly AiraStep[],
  id: string,
  state: ToolState,
  refusal: string | undefined,
  fontIssue?: FontIssue,
  bakedLayouts?: readonly string[],
): readonly AiraStep[] {
  return steps.map((step) => {
    if (step.kind !== "tool" || step.id !== id) return step
    return {
      kind: step.kind,
      id: step.id,
      name: step.name,
      state,
      ...(step.summary === undefined ? {} : { summary: step.summary }),
      ...(step.redo === true ? { redo: true } : {}),
      ...(state !== "refused" || refusal === undefined ? {} : { refusal }),
      ...(fontIssue === undefined ? {} : { fontIssue }),
      ...(bakedLayouts === undefined || bakedLayouts.length === 0 ? {} : { bakedLayouts }),
    }
  })
}

function changeAt(chat: AiraChat, at: number, change: (exchange: AiraExchange) => AiraExchange): AiraChat {
  return { ...chat, exchanges: chat.exchanges.map((exchange, index) => (index === at ? change(exchange) : exchange)) }
}

function withoutFailure({ undoFailed: _, ...exchange }: AiraExchange): AiraExchange {
  return exchange
}

function ended(steps: readonly AiraStep[]): readonly AiraStep[] {
  return steps.map((step) => (step.kind === "tool" && step.state === "working" ? { ...step, state: "stopped" } : step))
}

export function airaStep(chat: AiraChat, event: AiraEvent): AiraChat {
  switch (event.type) {
    case "ask": {
      const { openingSources: _, ...before } = chat
      const files = event.files ?? []
      const exchange: AiraExchange = { asked: event.text, steps: [], end: "working", runs: [] }
      return {
        ...before,
        requestAt: chat.history.length,
        ...(files.length === 0 ? {} : { openingSources: files.map(({ source }) => source) }),
        exchanges: [
          ...chat.exchanges,
          {
            ...exchange,
            ...(files.length === 0 ? {} : { files: files.map(({ details }) => details) }),
            ...(event.target === undefined ? {} : { target: event.target }),
            ...(event.pickedUp === true ? { pickedUp: true } : {}),
          },
        ],
      }
    }
    case "retry":
      return changeLast(chat, ({ pageClosed: _, ...last }) => ({
        ...last,
        steps: [...last.steps, { kind: "retry" }],
        end: "working",
      }))
    case "add":
      return changeLast(chat, (last) => ({
        ...last,
        steps: [
          ...last.steps,
          { kind: "added", text: event.text, ...(event.target === undefined ? {} : { target: event.target }) },
        ],
      }))
    case "question":
      return changeLast(chat, (last) => ({
        ...last,
        steps: [
          ...last.steps,
          {
            kind: "question",
            id: event.id,
            question: event.question,
            ...(event.held === undefined ? {} : { held: event.held }),
            ...(event.detail === undefined ? {} : { detail: event.detail }),
          },
        ],
      }))
    case "question-answered":
      return changeLast(chat, (last) => ({
        ...last,
        steps: last.steps.map((step) =>
          step.kind === "question" && step.id === event.id ? { ...step, answer: event.text } : step,
        ),
      }))
    case "text":
      return changeLast(chat, (last) => ({ ...last, steps: said(last.steps, event.text, event.fresh === true) }))
    case "tool-start":
      return chat
    case "tool":
      if (!hasStep(event.name)) return chat
      return changeLast(chat, (last) => ({
        ...last,
        steps: [
          ...last.steps,
          {
            kind: "tool",
            id: event.id,
            name: event.name,
            state: "working",
            ...(event.summary === undefined ? {} : { summary: event.summary }),
          },
        ],
      }))
    case "reply-dropped":
      return changeLast(chat, (last) => ({ ...last, steps: event.steps }))
    case "replied": {
      const { openingSources: _, ...before } = chat
      const next: AiraChat = {
        ...before,
        requestAt: event.requestAt,
        history: [...event.messages, { role: "assistant", content: event.content }],
        answers: [],
        usage: event.usage,
      }
      return changeLast(next, (last) => ({ ...last, steps: calledSteps(last.steps, event.content) }))
    }
    case "answered": {
      const { answer, run, other, state, refusal, fontIssue, bakedLayouts } = event
      const next = { ...chat, answers: [...chat.answers, answer] }
      return changeLast(next, (last) => ({
        ...last,
        steps: settled(last.steps, answer.tool_use_id, state, refusal, fontIssue, bakedLayouts),
        runs: withRun(last.runs, run),
        ...(other === undefined ? {} : { others: withOther(last.others, other) }),
      }))
    }
    case "plan-checking":
      return changeLast(chat, (last) => ({ ...last, run: event.run }))
    case "plan-result": {
      const next = { ...chat, answers: [...chat.answers, event.answer] }
      const run = event.run
      return run === undefined ? next : changeLast(next, (last) => ({ ...last, run }))
    }
    case "run-reopened":
      return changeLast(chat, (last) => ({ ...last, run: event.run }))
    case "run-unplanned":
      return changeLast(chat, (last) => ({ ...last, run: event.run, unplanned: true }))
    case "landed":
      return changeLast(chat, (last) => ({
        ...last,
        steps: settled(last.steps, event.id, "done", undefined),
        ...(event.deck === chat.deck || event.run === undefined
          ? { runs: withRun(last.runs, event.run) }
          : { others: withOther(last.others, { deck: event.deck, run: event.run, rev: 0 }) }),
      }))
    case "left":
      return changeLast(chat, (last) => ({
        ...last,
        others: (last.others ?? []).map((other) => (other.run === event.run ? { ...other, rev: event.rev } : other)),
      }))
    case "end": {
      const next = event.usage === undefined ? chat : { ...chat, usage: event.usage }
      return changeLast(next, (last) => ({
        ...last,
        end: event.end,
        steps: ended(last.steps).filter((step) => step.kind !== "tool" || event.past?.includes(step.id) !== true),
        ...(event.pageClosed === true ? { pageClosed: true } : {}),
      }))
    }
    case "undone":
    case "undo-stays":
      return changeAt(chat, event.exchange, (exchange) => ({
        ...withoutFailure(exchange),
        ...(event.type === "undone" ? { end: "undone" as const } : {}),
        ...(event.kept.length === 0 ? {} : { kept: event.kept }),
        ...(event.later === undefined || event.later.length === 0 ? {} : { later: event.later }),
        ...(event.left.length === 0 ? {} : { left: event.left }),
        ...(event.waiting.length === 0 ? {} : { waiting: event.waiting }),
      }))
    case "undo-refused":
      return changeAt(chat, event.exchange, (exchange) => ({ ...withoutFailure(exchange), undoRefused: true }))
    case "undo-failed":
      return changeAt(chat, event.exchange, (exchange) => ({
        ...exchange,
        runs: event.runs,
        undoFailed: event.reason ?? true,
      }))
  }
}
