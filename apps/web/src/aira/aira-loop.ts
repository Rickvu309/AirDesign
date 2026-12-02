import {
  airaAskTool,
  airaPlanTool,
  airaRoutes,
  readAiraQuestion,
  sentWithoutScreenshots,
  screenshotsIn,
  type AiraQuestion,
  type ModelMessage,
  type ReplyBlock,
  type ToolAnswer,
  type ToolCall,
} from "@airdesign/catalog"
import { toolAnswer, type FontIssue } from "@/aira/aira-answers"
import { type WeekUsage } from "@/aira/aira-wire"
import type { UndoStays } from "@airdesign/catalog"
import { fieldsOf } from "@/lib/fields-of"
import { takeTurn, waitForTurn } from "@/aira/aira-turn"
import { continueRequest, conversationContext, userMessage } from "@/aira/aira-context"
import { calledSteps } from "@/aira/aira-called-steps"
import { callTool, closeRuns, stopTool } from "@/aira/aira-tool-call"
import type { AiraRequest, AiraTarget } from "@/aira/aira-target"

import { callPlan, omittedCheckScreenshots, type PlanEvent } from "@/aira/aira-run"
import type { Attachment } from "@/aira/aira-attachments"
import type { AiraChat, AiraEnd, AiraExchange, AiraStep, ToolState } from "@/aira/aira-chat"

export type { AiraChat, AiraEnd, AiraExchange, AiraStep, ToolState } from "@/aira/aira-chat"

export type AiraEvent =
  | ({
      readonly type: "ask"
      readonly files?: readonly Attachment[]
      readonly pickedUp?: true | undefined
    } & AiraRequest)
  | { readonly type: "retry" }
  | ({ readonly type: "add" } & AiraRequest)
  | { readonly type: "question"; readonly id: string; readonly question: AiraQuestion }
  | { readonly type: "question-answered"; readonly id: string; readonly text: string }
  | { readonly type: "text"; readonly text: string }
  | { readonly type: "tool"; readonly id: string; readonly name: string }
  | PlanEvent
  | {
      readonly type: "replied"
      readonly messages: readonly ModelMessage[]
      readonly requestAt: number
      readonly content: readonly ReplyBlock[]
      readonly usage: WeekUsage
    }
  | {
      readonly type: "answered"
      readonly answer: ToolAnswer
      readonly state: ToolState
      readonly run: string | undefined
      readonly refusal?: string | undefined
      readonly bakedLayouts?: readonly string[] | undefined
      readonly fontIssue?: FontIssue | undefined
    }
  | { readonly type: "landed"; readonly run: string; readonly id: string }
  | { readonly type: "end"; readonly end: AiraEnd; readonly usage?: WeekUsage | undefined }
  | ({ readonly type: "undone" | "undo-stays"; readonly exchange: number } & UndoStays)
  | { readonly type: "undo-refused"; readonly exchange: number }
  | {
      readonly type: "undo-failed"
      readonly exchange: number
      readonly runs: readonly string[]
      readonly reason?: "size"
    }

export type AskOptions = {
  readonly signal: AbortSignal
  readonly show: (chat: AiraChat, event?: AiraEvent) => void
  readonly onToolStart?: (tool: Pick<ToolCall, "id" | "name">) => void
  readonly added?: () => AiraRequest | undefined
  readonly question?: (id: string, answer: (text: string) => void) => void
  readonly fetch?: typeof fetch
  readonly mint?: () => string
  readonly after?: Promise<AiraChat | undefined>
  readonly opened?: Promise<unknown>
  readonly pendingFonts?: () => readonly string[]
}

const continuationLimit = 2

export function airaChat(deck: string): AiraChat {
  return { deck, history: [], answers: [], exchanges: [], usage: null }
}

function withRun(runs: readonly string[], run: string | undefined): readonly string[] {
  return run === undefined || runs.includes(run) ? runs : [...runs, run]
}

function changeLast(chat: AiraChat, change: (exchange: AiraExchange) => AiraExchange): AiraChat {
  const last = chat.exchanges.at(-1)
  if (last === undefined) return chat
  return { ...chat, exchanges: [...chat.exchanges.slice(0, -1), change(last)] }
}

function said(steps: readonly AiraStep[], text: string): readonly AiraStep[] {
  const last = steps.at(-1)
  if (last?.kind !== "text") return [...steps, { kind: "text", text }]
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
      return changeLast(chat, (last) => ({ ...last, steps: [...last.steps, { kind: "retry" }], end: "working" }))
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
        steps: [...last.steps, { kind: "question", id: event.id, question: event.question }],
      }))
    case "question-answered":
      return changeLast(chat, (last) => ({
        ...last,
        steps: last.steps.map((step) =>
          step.kind === "question" && step.id === event.id ? { ...step, answer: event.text } : step,
        ),
      }))
    case "text":
      return changeLast(chat, (last) => ({ ...last, steps: said(last.steps, event.text) }))
    case "tool":
      if (event.name === airaPlanTool.name || event.name === airaAskTool.name) return chat
      return changeLast(chat, (last) => ({
        ...last,
        steps: [...last.steps, { kind: "tool", id: event.id, name: event.name, state: "working" }],
      }))
    case "replied": {
      const { openingSources: _, ...before } = chat
      const next: AiraChat = {
        ...before,
        requestAt: event.requestAt,
        history: [...event.messages.map(sentWithoutScreenshots), { role: "assistant", content: event.content }],
        answers: [],
        usage: event.usage,
      }
      return changeLast(next, (last) => ({ ...last, steps: calledSteps(last.steps, event.content) }))
    }
    case "answered": {
      const { answer, run, state, refusal, fontIssue, bakedLayouts } = event
      const next = { ...chat, answers: [...chat.answers, answer] }
      return changeLast(next, (last) => ({
        ...last,
        steps: settled(last.steps, answer.tool_use_id, state, refusal, fontIssue, bakedLayouts),
        runs: withRun(last.runs, run),
      }))
    }
    case "plan-checking":
      return changeLast(chat, (last) => ({ ...last, run: event.run }))
    case "plan-result": {
      const next = { ...chat, answers: [...chat.answers, event.answer] }
      const run = event.run
      return run === undefined ? next : changeLast(next, (last) => ({ ...last, run }))
    }
    case "plan-screenshot-omitted": {
      const answers = chat.answers.map(
        (answer) => event.answers.find((replaced) => replaced.tool_use_id === answer.tool_use_id) ?? answer,
      )
      return changeLast({ ...chat, answers }, (last) => ({ ...last, run: event.run }))
    }
    case "landed":
      return changeLast(chat, (last) => ({
        ...last,
        steps: settled(last.steps, event.id, "done", undefined),
        runs: withRun(last.runs, event.run),
      }))
    case "end": {
      const next = event.usage === undefined ? chat : { ...chat, usage: event.usage }
      return changeLast(next, (last) => ({ ...last, end: event.end, steps: ended(last.steps) }))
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

function untilStopped(work: Promise<unknown>, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve()
  return new Promise((resolve) => {
    void work.then(() => resolve())
    signal.addEventListener("abort", () => resolve(), { once: true })
  })
}

function stoppedAnswer(call: ToolCall): ToolAnswer {
  return toolAnswer(call.id, "The person stopped the run before this call. Nothing landed.", false)
}

async function stopAsk(send: typeof fetch, ask: string, call?: { deck: string; once: string }) {
  try {
    const response = await send(airaRoutes.stop.path, {
      method: airaRoutes.stop.method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(call === undefined ? { ask } : { ask, call }),
    })
    const runId = fieldsOf(await response.json())?.runId
    return typeof runId === "string" ? runId : undefined
  } catch {
    return undefined
  }
}

function continues(chat: AiraChat, before: AiraChat): boolean {
  return (
    chat.deck === before.deck &&
    before.exchanges.length <= chat.exchanges.length &&
    before.exchanges.every((exchange, index) => chat.exchanges[index]?.asked === exchange.asked)
  )
}

function landedIn(exchange: AiraExchange, before: AiraExchange | undefined): AiraExchange {
  const runs = (before?.runs ?? []).reduce(withRun, exchange.runs)
  return runs === exchange.runs ? exchange : { ...exchange, runs }
}

export function askAira(
  start: AiraChat,
  asked: string,
  options: AskOptions & { readonly target?: AiraTarget | undefined; readonly pickedUp?: true },
  files: readonly Attachment[] = [],
): Promise<AiraChat> {
  const request = { text: asked, target: options.target }
  return converse(
    start,
    { type: "ask", ...request, files, pickedUp: options.pickedUp },
    userMessage(
      start.answers,
      request,
      files.map(({ source }) => source),
    ),
    options,
  )
}

export function retryAira(start: AiraChat, options: AskOptions, request?: string): Promise<AiraChat> {
  const last = start.exchanges.at(-1)
  const asked = last?.asked ?? ""
  const waiting = start.answers.length > 0
  const inProgress = start.requestAt !== undefined && start.requestAt < start.history.length && last?.end !== "done"
  const resume = last?.end === "cut-off" ? start.history.length > 0 : !waiting && inProgress
  const retry = waiting && start.openingSources === undefined ? undefined : asked
  const text = request ?? (resume ? continueRequest : retry)
  const opening = text === undefined ? undefined : { text, target: text === continueRequest ? undefined : last?.target }
  return converse(start, { type: "retry" }, userMessage(start.answers, opening, start.openingSources), options)
}

async function askQuestion(
  id: string,
  question: AiraQuestion,
  receive: NonNullable<AskOptions["question"]>,
  signal: AbortSignal,
  update: (event: AiraEvent) => void,
): Promise<string | undefined> {
  update({ type: "question", id, question })
  if (signal.aborted) return undefined
  const text = await new Promise<string | undefined>((resolve) => {
    function finish(answer: string | undefined) {
      signal.removeEventListener("abort", stop)
      resolve(answer)
    }
    function stop() {
      finish(undefined)
    }
    signal.addEventListener("abort", stop, { once: true })
    receive(id, finish)
  })
  if (text === undefined || signal.aborted) return undefined
  update({ type: "question-answered", id, text })
  return text
}

async function converse(
  start: AiraChat,
  first: AiraEvent,
  opening: ModelMessage,
  options: AskOptions,
): Promise<AiraChat> {
  const send = options.fetch ?? fetch
  const mint = options.mint ?? crypto.randomUUID.bind(crypto)
  const ask = mint()
  const { signal } = options
  const opened = Promise.resolve(options.opened).catch(() => undefined)
  let chat = start
  function update(event: AiraEvent) {
    chat = airaStep(chat, event)
    options.show(chat, event)
  }
  update(first)
  const before = await options.after
  if (before !== undefined && continues(chat, before)) {
    chat = { ...chat, exchanges: chat.exchanges.map((exchange, index) => landedIn(exchange, before.exchanges[index])) }
    options.show(chat)
  }
  let sent = opening
  const closed = new Set<string>(first.type === "retry" ? (chat.exchanges.at(-1)?.runs ?? []) : [])
  let rpc = 1
  let continuations = 0
  let stopped: Promise<unknown> = Promise.resolve()
  let cut: { readonly once: string; readonly id: string } | undefined
  let screenshot: ReturnType<typeof screenshotsIn>[number] | undefined
  for (;;) {
    const run = chat.exchanges.at(-1)?.run
    const context = conversationContext(chat.history, sent, chat.requestAt ?? 0, run, screenshot)
    if (context === undefined) {
      update({ type: "end", end: "malformed" })
      break
    }
    const turned = await takeTurn(send, ask, chat.deck, context.request, signal, update)
    if (turned.kind === "wait") {
      await waitForTurn(turned.ms, signal)
      if (!signal.aborted) continue
      update({ type: "end", end: "stopped" })
      break
    }
    if (turned.kind === "ended") {
      if (turned.end === "stopped") stopped = stopAsk(send, ask)
      update({ type: "end", end: turned.end, usage: turned.usage })
      break
    }
    if (run !== undefined) screenshot = screenshotsIn(context.request.messages).at(-1) ?? screenshot
    const capped = turned.stop === "max_tokens"
    const content: readonly ReplyBlock[] =
      capped && turned.content.length === 0 ? [{ type: "text", text: "My reply was cut off." }] : turned.content
    update({ type: "replied", ...context.stored, content, usage: turned.usage })
    const calls = turned.content.filter((block) => block.type === "tool_use")
    if (calls.length === 0 && !capped) {
      update({ type: "end", end: "done" })
      break
    }
    if (calls.length > 0) await untilStopped(opened, signal)
    for (const call of calls) {
      if (signal.aborted) {
        update({ type: "answered", answer: stoppedAnswer(call), state: "stopped", run: undefined })
        continue
      }
      if (call.name === airaAskTool.name) {
        const question = readAiraQuestion(call.input)
        const alreadyAsked = chat.exchanges.at(-1)?.steps.some((step) => step.kind === "question") === true
        const receive = options.question
        const valid = question !== undefined && calls.length === 1 && !alreadyAsked && receive !== undefined
        const text = valid ? await askQuestion(call.id, question, receive, signal, update) : undefined
        const answer =
          text !== undefined
            ? toolAnswer(call.id, text, true)
            : signal.aborted
              ? stoppedAnswer(call)
              : toolAnswer(
                  call.id,
                  "Ask one question by itself, at most once per request, with two to four distinct options. Otherwise use your judgment.",
                  false,
                )
        update({ type: "answered", answer, state: text === undefined ? "refused" : "done", run: undefined })
        continue
      }
      if (call.name === airaPlanTool.name) {
        await callPlan({
          call,
          deck: chat.deck,
          previous: chat.exchanges.at(-1)?.run,
          answers: chat.answers,
          send,
          rpc,
          signal,
          update,
        })
        rpc += 1
        continue
      }
      options.onToolStart?.(call)
      const called = await callTool(send, rpc, call, signal, `${ask}-${String(rpc)}`, options.pendingFonts)
      rpc += 1
      const runId = call.input.runId
      if (called.ok && call.name === stopTool && typeof runId === "string") closed.add(runId)
      if (called.cut !== undefined) cut = { once: called.cut, id: call.id }
      const state = called.stopped === true ? "stopped" : called.ok ? "done" : "refused"
      update({
        type: "answered",
        answer: called.answer,
        state,
        run: called.run,
        refusal: called.refusal,
        fontIssue: called.fontIssue,
        bakedLayouts: called.bakedLayouts,
      })
    }
    if (signal.aborted) {
      update({ type: "end", end: "stopped" })
      break
    }
    if (capped && continuations === continuationLimit) {
      update({ type: "end", end: "cut-off" })
      break
    }
    continuations = capped ? continuations + 1 : 0
    const more = options.added?.()
    if (more !== undefined) update({ type: "add", ...more })
    const instruction = more ?? (capped ? { text: continueRequest } : undefined)
    sent = userMessage(chat.answers, instruction)
    const updatedRun = chat.exchanges.at(-1)?.run
    if (updatedRun !== undefined) {
      const omitted = omittedCheckScreenshots(updatedRun, calls, sent)
      if (omitted !== undefined) {
        update(omitted)
        sent = userMessage(chat.answers, instruction)
      }
    }
  }
  const landed = cut === undefined ? undefined : await stopAsk(send, ask, { deck: chat.deck, once: cut.once })
  if (landed !== undefined && cut !== undefined) update({ type: "landed", run: landed, id: cut.id })
  const open = (chat.exchanges.at(-1)?.runs ?? []).filter((runId) => !closed.has(runId))
  await Promise.all([stopped, closeRuns(send, chat.deck, open, rpc)])
  return chat
}

export function settledByRuns(exchange: AiraExchange, undoneRun: (run: string) => boolean | undefined): AiraExchange {
  if ((exchange.end !== "done" && exchange.end !== "undone") || exchange.runs.length === 0) return exchange
  const states = exchange.runs.map(undoneRun)
  if (states.some((state) => state === undefined)) return exchange
  const undone = states.every((state) => state === true)
  if (undone === (exchange.end === "undone")) return exchange
  const {
    undoRefused: _refused,
    undoFailed: _failed,
    kept: _kept,
    later: _later,
    left: _left,
    waiting: _waiting,
    ...settled
  } = exchange
  return undone ? { ...settled, end: "undone" } : { ...settled, end: "done" }
}
