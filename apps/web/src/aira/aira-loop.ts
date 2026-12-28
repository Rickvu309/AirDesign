import {
  airaAskTool,
  airaContinueRequest,
  airaPlanTool,
  readAiraQuestion,
  type AiraQuestion,
  type Run,
  type ModelMessage,
  type ReplyBlock,
  type ToolAnswer,
  type ToolCall,
} from "@airdesign/catalog"
import { toolAnswer, type FontIssue } from "@/aira/aira-answers"
import { type WeekUsage } from "@/aira/aira-wire"
import type { UndoStays } from "@airdesign/catalog"
import { sizeOnAuto } from "@/aira/auto-size"
import { nextTurn } from "@/aira/aira-turn"
import { conversationContext, userMessage, withAutoSize, withFilm } from "@/aira/aira-context"
import { earlyCalls, inOneRun, runAfter, upTo, type Ran } from "@/aira/aira-early"
import { pageLeft, stopAsk, stoppedAnswer } from "@/aira/aira-stop"
import { filmNow } from "@/aira/aira-film-note"
import { askQuestion } from "@/aira/aira-ask-question"
import { hasStep } from "@/aira/aira-called-steps"
import { airaStep, withRun } from "@/aira/aira-step"
import { pastTries } from "@/aira/aira-past-tries"
import { callTool, closeRuns, stopTool, bringsRun } from "@/aira/aira-tool-call"
import { personQuestion, personSaid, type Conversation } from "@/aira/aira-person"
import type { AiraRequest, AiraTarget } from "@/aira/aira-target"
import { airaCopy, airaFileCopy } from "@/copy/aira-copy"
export { airaStep } from "@/aira/aira-step"

import {
  callPlan,
  changedSlidesRun,
  checkedCount,
  editedCheckedRows,
  markCheckedRows,
  reopenRows,
  unmarkedCheckedRows,
  type CheckedMarks,
  type PlanEvent,
  type SlideMarks,
} from "@/aira/aira-run"
import type { Attachment } from "@/aira/aira-attachments"
import type { AiraChat, AiraEnd, AiraExchange, AiraStep, OtherFile, ToolState } from "@/aira/aira-chat"
import type { Product } from "@airdesign/doom"

export type { AiraChat, AiraEnd, AiraExchange, AiraStep, OtherFile, ToolState } from "@/aira/aira-chat"

export type AiraEvent =
  | ({
      readonly type: "ask"
      readonly files?: readonly Attachment[]
      readonly pickedUp?: true | undefined
    } & AiraRequest)
  | { readonly type: "retry" }
  | ({ readonly type: "add" } & AiraRequest)
  | {
      readonly type: "question"
      readonly id: string
      readonly question: AiraQuestion
      readonly held?: true
      readonly detail?: string
    }
  | { readonly type: "question-answered"; readonly id: string; readonly text: string }
  | { readonly type: "text"; readonly text: string; readonly fresh?: true }
  | {
      readonly type: "tool-start"
      readonly id: string
      readonly name: string
      readonly said?: string
      readonly summary?: string
    }
  | { readonly type: "tool"; readonly id: string; readonly name: string; readonly summary?: string }
  | { readonly type: "reply-dropped"; readonly steps: readonly AiraStep[] }
  | PlanEvent
  | { readonly type: "run-reopened" | "run-unplanned"; readonly run: Run }
  | {
      readonly type: "replied"
      readonly messages: readonly ModelMessage[]
      readonly requestAt: number
      readonly content: readonly ReplyBlock[]
      readonly usage: WeekUsage | null
    }
  | {
      readonly type: "answered"
      readonly answer: ToolAnswer
      readonly state: ToolState
      readonly run: string | undefined
      readonly other?: OtherFile | undefined
      readonly refusal?: string | undefined
      readonly bakedLayouts?: readonly string[] | undefined
      readonly fontIssue?: FontIssue | undefined
    }
  | { readonly type: "landed"; readonly run: string | undefined; readonly id: string; readonly deck: string }
  | { readonly type: "left"; readonly run: string; readonly rev: number }
  | {
      readonly type: "end"
      readonly end: AiraEnd
      readonly usage?: WeekUsage | undefined
      readonly pageClosed?: true
      readonly past?: readonly string[]
    }
  | ({ readonly type: "undone" | "undo-stays"; readonly exchange: number } & UndoStays)
  | { readonly type: "undo-refused"; readonly exchange: number }
  | {
      readonly type: "undo-failed"
      readonly exchange: number
      readonly runs: readonly string[]
      readonly reason?: "size" | "expired"
    }

const personAsks = 4

export type AskOptions = {
  readonly product: Product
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
  readonly changedSlides?: (runs: readonly string[], rev: number, signal: AbortSignal) => Promise<SlideMarks>
  readonly conversation?: () => Conversation | undefined
}

export function airaChat(deck: string): AiraChat {
  return { deck, history: [], answers: [], exchanges: [], usage: null }
}

function untilStopped(work: Promise<unknown>, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve()
  return new Promise((resolve) => {
    void work.then(() => resolve())
    signal.addEventListener("abort", () => resolve(), { once: true })
  })
}

function deckOf({ input }: ToolCall, open: string): string {
  return typeof input.deck === "string" ? input.deck : open
}

function continues(chat: AiraChat, before: AiraChat): boolean {
  return (
    chat.deck === before.deck &&
    before.exchanges.length <= chat.exchanges.length &&
    before.exchanges.every((exchange, index) => chat.exchanges[index]?.asked === exchange.asked)
  )
}

function runsOf(exchange: AiraExchange | undefined): readonly string[] {
  return [...(exchange?.runs ?? []), ...(exchange?.others ?? []).map(({ run }) => run)]
}

function landedIn(exchange: AiraExchange, before: AiraExchange | undefined): AiraExchange {
  const runs = (before?.runs ?? []).reduce(withRun, exchange.runs)
  const others = before?.others ?? exchange.others
  if (runs === exchange.runs && others === exchange.others) return exchange
  return { ...exchange, runs, ...(others === undefined ? {} : { others }) }
}

export function opened(start: AiraChat, message: ModelMessage, product: Product): ModelMessage {
  return start.history.length === 0 && sizeOnAuto(start.deck) ? withAutoSize(message, product) : message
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
    opened(
      start,
      userMessage(
        start.answers,
        request,
        files.map(({ source }) => source),
      ),
      options.product,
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
  const text = request ?? (resume ? airaContinueRequest : retry)
  const opening =
    text === undefined ? undefined : { text, target: text === airaContinueRequest ? undefined : last?.target }
  const message = userMessage(start.answers, opening, start.openingSources)
  return converse(start, { type: "retry" }, opened(start, message, options.product), options)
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
  const { signal, product } = options
  const opened = Promise.resolve(options.opened).catch(() => undefined)
  let chat = start
  function update(told: AiraEvent) {
    const left = told.type === "end" && told.end === "stopped" && signal.reason === pageLeft
    const event = left ? { ...told, pageClosed: true as const } : told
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
  const closed = new Set<string>(first.type === "retry" ? runsOf(chat.exchanges.at(-1)) : [])
  let rpc = 1
  let landedRev = 0
  let openRun: string | undefined
  let lost = product === "motion" && first.type === "retry"
  let cutOutput = 0
  let midSentence = false
  let pushedAt: string | undefined
  const progress = () => `${String(checkedCount(chat.exchanges.at(-1)?.run))} ${String(landedRev)} ${String(cutOutput)}`
  let stopped: Promise<unknown> = Promise.resolve()
  let cut: { readonly once: string; readonly call: ToolCall } | undefined
  const checked: CheckedMarks = new WeakMap()
  const allowed = new Set<string>()
  const said = () => personSaid(chat, options.conversation?.(), allowed)
  const slideMarks = () => options.changedSlides?.(chat.exchanges.at(-1)?.runs ?? [], landedRev, signal)
  if (product === "motion") {
    await untilStopped(opened, signal)
    const film = await filmNow(send, rpc, chat.deck, signal)
    rpc += 1
    if (film !== undefined) sent = withFilm(opening, film)
  }
  async function runCall(call: ToolCall): Promise<Ran> {
    await untilStopped(opened, signal)
    const once = `${ask}-${String(rpc)}`
    if (signal.aborted)
      return { called: { answer: stoppedAnswer(call), ok: false, run: undefined, stopped: true }, once, sent: call }
    options.onToolStart?.(call)
    const asked = product === "motion" ? inOneRun(call, chat.deck, openRun) : call
    const called = await callTool(send, rpc, asked, signal, once, options.pendingFonts, said())
    rpc += 1
    openRun = runAfter(call, called, chat.deck, openRun)
    return { called, once, sent: asked }
  }
  const landedEarly = ({ id }: ToolCall, { called }: Ran) => {
    if (called.landed !== undefined && called.run !== undefined)
      update({ type: "landed", run: called.run, id, deck: called.landed.deck })
  }
  for (;;) {
    const run = chat.exchanges.at(-1)?.run
    const context = conversationContext(chat.history, sent, chat.requestAt ?? 0, run)
    if (context === undefined) {
      update({ type: "end", end: "malformed" })
      break
    }
    const planned = run !== undefined
    let pending = ""
    let apart: boolean = !midSentence
    let goesOn = false
    const showText = () => {
      if (pending !== "") update({ type: "text", text: pending, ...(goesOn ? {} : { fresh: true }) })
      pending = ""
    }
    const showTurn = (event: AiraEvent) => {
      if (event.type === "text") {
        const fresh = apart
        apart = false
        if (planned) {
          if (pending === "") goesOn = !fresh
          pending += fresh && pending !== "" ? `\n\n${event.text}` : event.text
        } else update(fresh ? { ...event, fresh } : event)
        return
      }
      if (event.type === "tool-start") {
        apart = true
        if (hasStep(event.name)) update(pending === "" ? event : { ...event, said: pending })
        return
      }
      showText()
      update(event)
    }
    const shownBefore = chat.exchanges.at(-1)?.steps ?? []
    const dropped = () => {
      pending = ""
      apart = !midSentence
      update({ type: "reply-dropped", steps: shownBefore })
    }
    const early = earlyCalls(product === "motion" && !planned ? runCall : undefined, landedEarly, lost)
    const turned = await nextTurn(send, ask, chat.deck, context, signal, showTurn, dropped, early)
    if (turned.kind === "ended") {
      if (turned.end === "stopped") stopped = stopAsk(send, ask)
      for (const { called, sent: call } of await early.settled())
        if (called.cut !== undefined) cut = { once: called.cut, call }
      update({ type: "end", end: turned.end, usage: turned.usage })
      break
    }
    lost = turned.lost === true
    if (lost) update({ type: "reply-dropped", steps: upTo(chat.exchanges.at(-1)?.steps ?? [], turned.content) })
    const capped = turned.stop === "max_tokens"
    if (capped && turned.content.length > 0) cutOutput += 1
    midSentence = capped && !apart
    const declined = turned.stop === "refusal"
    const written = declined ? early.written() : undefined
    if (declined && written === undefined) dropped()
    const reply = declined ? (written ?? []) : turned.content
    const silent = !reply.some((block) => block.type === "text" || block.type === "tool_use")
    const notice = declined ? airaCopy.declined : capped ? "My reply was cut off." : airaFileCopy[product].noReply
    const content: readonly ReplyBlock[] = silent ? [...reply, { type: "text", text: notice }] : reply
    const calls = content.filter((block) => block.type === "tool_use")
    if (silent && !capped) update({ type: "text", text: notice, fresh: true })
    if (calls.length > 0 || capped) showText()
    update({ type: "replied", ...context, content, usage: turned.usage ?? chat.usage })
    if (calls.length === 0 && !capped) {
      const exchange = chat.exchanges.at(-1)
      if (
        product !== "motion" &&
        exchange !== undefined &&
        exchange.run === undefined &&
        options.changedSlides !== undefined
      ) {
        const slides = [...(await options.changedSlides(exchange.runs, landedRev, signal)).keys()]
        const run = await changedSlidesRun({
          product,
          asked: exchange.asked,
          slides,
          deck: chat.deck,
          send,
          rpc,
          signal,
          said: said(),
        })
        rpc += slides.length
        if (signal.aborted) {
          update({ type: "end", end: "stopped" })
          break
        }
        if (run !== undefined) update({ type: "run-unplanned", run })
      }
      showText()
      update({ type: "end", end: "done", past: product === "motion" ? pastTries(chat) : [] })
      break
    }
    if (calls.length > 0) await untilStopped(opened, signal)
    for (const call of calls) {
      if (signal.aborted && early.ran(call.id) === undefined) {
        update({ type: "answered", answer: stoppedAnswer(call), state: "stopped", run: undefined })
        continue
      }
      if (call.name === airaAskTool.name) {
        const question = readAiraQuestion(call.input)
        const alreadyAsked =
          chat.exchanges
            .at(-1)
            ?.steps.some((step) => step.kind === "question" && step.held !== true && step.answer !== undefined) === true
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
          product,
          call,
          deck: chat.deck,
          previous: chat.exchanges.at(-1)?.run,
          answers: chat.answers,
          send,
          rpc,
          signal,
          update,
          said: said(),
        })
        rpc += 2
        continue
      }
      const unmarked = unmarkedCheckedRows(chat.exchanges.at(-1)?.run, checked)
      const baseline = unmarked.length === 0 ? undefined : await slideMarks()
      if (baseline !== undefined) markCheckedRows(unmarked, checked, baseline)
      const ran = (await early.ran(call.id)) ?? (await runCall(call))
      const { once, sent: asked } = ran
      let { called } = ran
      for (let turn = 0; called.ask !== undefined && turn < personAsks; turn += 1) {
        const held = personQuestion(product, called.ask)
        const receive = options.question
        const text =
          receive === undefined
            ? undefined
            : await askQuestion(`${call.id}-person-${String(turn)}`, held.question, receive, signal, update, held)
        if (text !== held.yes) {
          const { ask: _ask, ...rest } = called
          called = { ...rest, answer: signal.aborted ? stoppedAnswer(call) : toolAnswer(call.id, held.refused, false) }
          break
        }
        allowed.add(held.allow)
        called = await callTool(send, rpc, asked, signal, once, options.pendingFonts, said())
        rpc += 1
        openRun = runAfter(call, called, chat.deck, openRun)
      }
      const runId = call.input.runId
      if (called.ok && call.name === stopTool && typeof runId === "string") closed.add(runId)
      if (called.cut !== undefined) cut = { once: called.cut, call }
      if (called.landed?.deck === chat.deck) landedRev = Math.max(landedRev, called.landed.rev)
      const { landed, run: landedRun } = called
      const other =
        landed !== undefined && landedRun !== undefined && landed.deck !== chat.deck
          ? { ...landed, run: landedRun, ...(call.name === stopTool ? { closed: true as const } : {}) }
          : undefined
      const state = called.stopped === true ? "stopped" : called.ok ? "done" : "refused"
      update({
        type: "answered",
        answer: called.answer,
        state,
        run: other === undefined && bringsRun(call) ? landedRun : undefined,
        other,
        refusal: called.refusal,
        fontIssue: called.fontIssue,
        bakedLayouts: called.bakedLayouts,
      })
      const current = chat.exchanges.at(-1)?.run
      if (called.landed?.deck !== chat.deck || current?.rows.some((row) => checked.has(row)) !== true) continue
      const marks = await slideMarks()
      const edited = marks === undefined ? new Set<string>() : editedCheckedRows(current, checked, marks)
      if (edited.size > 0) update({ type: "run-reopened", run: reopenRows(current, edited) })
    }
    if (signal.aborted) {
      update({ type: "end", end: "stopped" })
      break
    }
    if (capped && pushedAt === progress()) {
      update({ type: "end", end: "cut-off" })
      break
    }
    if (capped) pushedAt = progress()
    const more = options.added?.()
    if (more !== undefined) update({ type: "add", ...more })
    const instruction = more ?? (capped ? { text: airaContinueRequest } : undefined)
    sent = userMessage(chat.answers, instruction)
  }
  if (cut !== undefined) {
    const at = deckOf(cut.call, chat.deck)
    const landed = await stopAsk(send, ask, { deck: at, once: cut.once })
    const run = bringsRun(cut.call) ? landed : undefined
    if (landed !== undefined) update({ type: "landed", run, id: cut.call.id, deck: at })
  }
  const open = (chat.exchanges.at(-1)?.runs ?? []).filter((runId) => !closed.has(runId))
  const others = (chat.exchanges.at(-1)?.others ?? []).filter(({ run }) => !closed.has(run))
  const closing = async () => {
    await closeRuns(send, chat.deck, open, rpc)
    for (const [at, { deck, run }] of others.entries()) {
      const rev = await closeRuns(send, deck, [run], rpc + open.length + at)
      if (rev !== undefined) update({ type: "left", run, rev })
    }
  }
  await Promise.all([stopped, closing()])
  return chat
}
