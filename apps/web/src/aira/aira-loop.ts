import {
  airaTodoTool,
  airaRoutes,
  catalog,
  projectTools,
  readAiraTodo,
  sentWithoutScreenshots,
  type AgentOp,
  type AiraTodo,
  type ModelMessage,
  type ReplyBlock,
  type ToolAnswer,
  type ToolCall,
} from "@airdesign/catalog"
import { cappedScreenshots, readFontIssue, stringList, toolAnswer, type FontIssue } from "@/aira/aira-answers"
import { sendTool, type WeekUsage } from "@/aira/aira-wire"
import type { UndoStays } from "@airdesign/catalog"
import { fieldsOf } from "@/lib/fields-of"
import { takeTurn } from "@/aira/aira-turn"
import { turnContext } from "@/aira/aira-context"
import { calledSteps } from "@/aira/aira-called-steps"

export type ToolState = "working" | "done" | "refused" | "stopped"

export type AiraStep =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "added"; readonly text: string }
  | {
      readonly kind: "tool"
      readonly id: string
      readonly name: string
      readonly state: ToolState
      readonly summary?: string
      readonly refusal?: string
      readonly bakedLayouts?: readonly string[] | undefined
      readonly fontIssue?: FontIssue
    }
  | { readonly kind: "retry" }

export type AiraEnd =
  | "working"
  | "done"
  | "stopped"
  | "failed"
  | "out-of-usage"
  | "signed-out"
  | "country"
  | "off"
  | "malformed"
  | "undone"

export type AiraExchange = {
  readonly asked: string
  readonly steps: readonly AiraStep[]
  readonly todo?: AiraTodo
  readonly end: AiraEnd
  readonly runs: readonly string[]
  readonly undoRefused?: true
  readonly undoFailed?: true | "size"
  readonly kept?: readonly string[]
  readonly later?: readonly string[]
  readonly left?: readonly string[]
  readonly waiting?: readonly string[]
}

export type AiraChat = {
  readonly deck: string
  readonly history: readonly ModelMessage[]
  readonly requestAt?: number
  readonly answers: readonly ToolAnswer[]
  readonly exchanges: readonly AiraExchange[]
  readonly usage: WeekUsage | null
}

export type AiraEvent =
  | { readonly type: "ask"; readonly text: string }
  | { readonly type: "retry" }
  | { readonly type: "add"; readonly text: string }
  | { readonly type: "text"; readonly text: string }
  | { readonly type: "tool"; readonly id: string; readonly name: string }
  | { readonly type: "todo"; readonly answer: ToolAnswer; readonly todo: AiraTodo | undefined }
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
  readonly added?: () => string | undefined
  readonly fetch?: typeof fetch
  readonly mint?: () => string
  readonly after?: Promise<AiraChat | undefined>
  readonly opened?: Promise<unknown>
  readonly pendingFonts?: () => readonly string[]
}

type Called = {
  readonly answer: ToolAnswer
  readonly ok: boolean
  readonly run: string | undefined
  readonly stopped?: true
  readonly cut?: string
  readonly refusal?: string
  readonly bakedLayouts?: readonly string[] | undefined
  readonly fontIssue?: FontIssue
}

const tools = projectTools(catalog)
const opOf: ReadonlyMap<string, AgentOp> = new Map(tools.map((tool) => [tool.name, tool.op]))
const stopTool = tools.find((tool) => tool.op === "stop_run")?.name ?? ""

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
    case "ask":
      return {
        ...chat,
        requestAt: chat.history.length,
        exchanges: [...chat.exchanges, { asked: event.text, steps: [], end: "working", runs: [] }],
      }
    case "retry":
      return changeLast(chat, (last) => ({ ...last, steps: [...last.steps, { kind: "retry" }], end: "working" }))
    case "add":
      return changeLast(chat, (last) => ({ ...last, steps: [...last.steps, { kind: "added", text: event.text }] }))
    case "text":
      return changeLast(chat, (last) => ({ ...last, steps: said(last.steps, event.text) }))
    case "tool":
      if (event.name === airaTodoTool.name) return chat
      return changeLast(chat, (last) => ({
        ...last,
        steps: [...last.steps, { kind: "tool", id: event.id, name: event.name, state: "working" }],
      }))
    case "replied": {
      const next: AiraChat = {
        ...chat,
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
    case "todo": {
      const next = { ...chat, answers: [...chat.answers, event.answer] }
      const todo = event.todo
      return todo === undefined ? next : changeLast(next, (last) => ({ ...last, todo }))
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

function userMessage(given: readonly ToolAnswer[], text: string | undefined): ModelMessage {
  const answers = cappedScreenshots(given)
  if (answers.length === 0) return { role: "user", content: text ?? "" }
  return { role: "user", content: text === undefined ? answers : [...answers, { type: "text", text }] }
}

function interruptedAnswer(call: ToolCall): ToolAnswer {
  return toolAnswer(
    call.id,
    changes(call)
      ? "The person stopped the run while this call was running. It may have landed: read the deck before relying on it."
      : "The person stopped the run while this call was running. Nothing changed.",
    false,
  )
}

function untilStopped(work: Promise<unknown>, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve()
  return new Promise((resolve) => {
    void work.then(() => resolve())
    signal.addEventListener("abort", () => resolve(), { once: true })
  })
}

function waitForTurn(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve()
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer)
      signal.removeEventListener("abort", finish)
      resolve()
    }
    const timer = setTimeout(finish, ms)
    signal.addEventListener("abort", finish, { once: true })
  })
}

function changes(call: ToolCall): boolean {
  return catalog[opOf.get(call.name) ?? "get_app_state"].kind === "command"
}

async function callTool(
  send: typeof fetch,
  rpc: number,
  call: ToolCall,
  signal: AbortSignal,
  once: string,
  pendingFonts: AskOptions["pendingFonts"],
  again = true,
): Promise<Called> {
  const sent = changes(call) ? once : undefined
  try {
    const outcome = await sendTool(
      send,
      rpc,
      call.name,
      call.input,
      signal,
      sent,
      sent === undefined ? [] : pendingFonts?.(),
    )
    const run = outcome.fields?.runId
    const edited = outcome.ok && changes(call) && typeof run === "string"
    const answer = toolAnswer(call.id, outcome.text, outcome.ok, outcome.screenshots)
    const refusal = outcome.fields?.refusal
    if (outcome.ok || typeof refusal !== "string") {
      const bakedLayouts = stringList(outcome.fields?.bakedLayouts)
      return { answer, ok: outcome.ok, run: edited ? run : undefined, bakedLayouts }
    }
    const fontIssue = refusal === "fonts" ? readFontIssue(outcome.fields) : undefined
    return { answer, ok: false, run: undefined, refusal, ...(fontIssue === undefined ? {} : { fontIssue }) }
  } catch {
    if (signal.aborted) {
      const stopped = { answer: interruptedAnswer(call), ok: false, run: undefined, stopped: true } as const
      return sent === undefined ? stopped : { ...stopped, cut: sent }
    }
    if (sent !== undefined && again) return callTool(send, rpc, call, signal, once, pendingFonts, false)
    const lost =
      sent === undefined
        ? "The call did not reach the server. Nothing landed."
        : "The call did not reach the server, or its answer was lost. Read the deck before sending it again."
    return { answer: toolAnswer(call.id, lost, false), ok: false, run: undefined, refusal: "unreached" }
  }
}

function stoppedAnswer(call: ToolCall): ToolAnswer {
  return toolAnswer(call.id, "The person stopped the run before this call. Nothing landed.", false)
}

function todoUpdate(call: ToolCall, previous: AiraTodo | undefined): AiraEvent {
  const proposed = readAiraTodo(call.input)
  const completed = previous?.completed ?? 0
  const accepted =
    proposed !== undefined &&
    proposed.completed >= completed &&
    proposed.completed <= (previous === undefined ? 0 : completed + 1) &&
    proposed.tasks.slice(0, proposed.completed).every((task, index) => task === previous?.tasks[index])
  return accepted
    ? { type: "todo", todo: proposed, answer: toolAnswer(call.id, "Todo updated.", true) }
    : {
        type: "todo",
        todo: undefined,
        answer: toolAnswer(
          call.id,
          "Send the full Todo with 1 to 32 short task titles. Start at zero completed. To advance, keep the titles of finished tasks and increase completed by one.",
          false,
        ),
      }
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

async function closeRuns(send: typeof fetch, deck: string, runs: readonly string[], rpc: number): Promise<void> {
  for (const [index, runId] of runs.entries()) {
    try {
      await sendTool(send, rpc + index, stopTool, { deck, runId })
    } catch {
      continue
    }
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

export function askAira(start: AiraChat, asked: string, options: AskOptions): Promise<AiraChat> {
  return converse(start, { type: "ask", text: asked }, userMessage(start.answers, asked), options)
}

export function retryAira(start: AiraChat, options: AskOptions, request?: string): Promise<AiraChat> {
  const asked = start.exchanges.at(-1)?.asked ?? ""
  const waiting = start.answers.length > 0
  return converse(
    start,
    { type: "retry" },
    userMessage(start.answers, request ?? (waiting ? undefined : asked)),
    options,
  )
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
  let stopped: Promise<unknown> = Promise.resolve()
  let cut: { readonly once: string; readonly id: string } | undefined
  for (;;) {
    const context = turnContext(chat.history, sent, chat.requestAt ?? 0)
    if (context === undefined) {
      update({ type: "end", end: "malformed" })
      break
    }
    const turned = await takeTurn(send, ask, chat.deck, context.messages, signal, update)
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
    update({ type: "replied", ...context, content: turned.content, usage: turned.usage })
    const calls = turned.content.filter((block) => block.type === "tool_use")
    if (calls.length === 0) {
      update({ type: "end", end: "done" })
      break
    }
    await untilStopped(opened, signal)
    for (const call of calls) {
      if (signal.aborted) {
        update({ type: "answered", answer: stoppedAnswer(call), state: "stopped", run: undefined })
        continue
      }
      if (call.name === airaTodoTool.name) {
        update(todoUpdate(call, chat.exchanges.at(-1)?.todo))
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
    const more = options.added?.()
    if (more !== undefined) update({ type: "add", text: more })
    sent = userMessage(chat.answers, more)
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
