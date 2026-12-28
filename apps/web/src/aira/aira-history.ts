import { readFontIssue, stringList } from "@/aira/aira-answers"
import { bytesOf } from "@airdesign/doom"
import {
  airaBodyCap,
  airaFileCap,
  airaFilenameCap,
  airaMessageCap,
  airaTextCap,
  readAiraRun,
  airaTargetPrefix,
  readAiraQuestion,
  readTurn,
  sentWithoutScreenshots,
  withoutScreenshots,
  type ModelMessage,
  type ToolAnswer,
} from "@airdesign/catalog"
import { turnContext } from "@/aira/aira-context"
import { readAiraTarget } from "@/aira/aira-target"
import { fieldsOf } from "@/lib/fields-of"
import { stepSummary } from "@/aira/aira-called-steps"
import type { AttachmentDetails } from "@/aira/aira-attachments"
import {
  airaChat,
  airaStep,
  type AiraChat,
  type AiraEnd,
  type AiraExchange,
  type AiraStep,
  type OtherFile,
  type ToolState,
} from "@/aira/aira-loop"

export type SavedChat = {
  readonly id: string
  readonly deck: string
  readonly title: string
  readonly asked: string
  readonly started: number
  readonly updated: number
  readonly history: readonly ModelMessage[]
  readonly requestAt?: number
  readonly answers: readonly ToolAnswer[]
  readonly exchanges: readonly AiraExchange[]
  readonly notifyAsked?: true
}

export type SaveQueue = { readonly writing: boolean; readonly next: readonly SavedChat[] }

type SaveEvent = { readonly type: "changed"; readonly chat: SavedChat } | { readonly type: "written" }

export const chatsKept = 20
export const chatBytes = 262_144
export const leftOut = "Left out to save space on this device."
const closedAnswer = "The page closed before this call finished. Read the deck before you rely on it."

const titleLength = 120
const ends: ReadonlySet<string> = new Set<AiraEnd>([
  "working",
  "done",
  "stopped",
  "failed",
  "overloaded",
  "connection-lost",
  "turn-open",
  "cut-off",
  "out-of-usage",
  "newcomers",
  "signed-out",
  "country",
  "off",
  "malformed",
  "undone",
])
const toolStates: ReadonlySet<string> = new Set(["working", "done", "refused", "stopped"])

function sizeOf(value: unknown): number {
  return bytesOf(JSON.stringify(value))
}

export function chatTitle(asked: string): string {
  const line = asked.trim().split("\n")[0] ?? ""
  const end = /[.!?](?=\s|$)/u.exec(line)
  const sentence = (end === null ? line : line.slice(0, end.index + 1)).replace(/\s+/gu, " ").trim()
  const space = sentence.lastIndexOf(" ", titleLength)
  const cut =
    sentence.length <= titleLength
      ? sentence
      : space > 0
        ? sentence.slice(0, space)
        : [...sentence].slice(0, titleLength).join("")
  const title = cut.replace(/(?<![\s.,;:!?…\-\u2013\u2014])[\s.,;:!?…\-\u2013\u2014]+$/u, "")
  return title === "" ? [...line].slice(0, titleLength).join("") : title
}

function withoutResults(message: ModelMessage): ModelMessage {
  if (message.role !== "user" || typeof message.content === "string") return message
  return {
    ...message,
    content: message.content.map((block) => (block.type === "tool_result" ? { ...block, content: leftOut } : block)),
  }
}

function fitModel(chat: SavedChat, cap: number): SavedChat | undefined {
  const probe: ModelMessage = { role: "user", content: chat.answers.length === 0 ? "probe" : chat.answers }
  const context = turnContext(chat.history, probe, chat.requestAt ?? 0, cap, cap)
  if (context === undefined) return undefined
  return {
    ...chat,
    history: context.messages.slice(0, -1),
    answers: toolAnswers(context.messages.at(-1)),
    ...(chat.requestAt === undefined ? {} : { requestAt: context.requestAt }),
  }
}

function fitted(chat: SavedChat): SavedChat {
  if (sizeOf(chat) <= chatBytes) {
    if (chat.history.length < airaMessageCap) return chat
    return fitModel(chat, airaBodyCap) ?? withoutModel(chat)
  }
  const history = [...chat.history]
  let size = sizeOf(chat)
  for (const [index, message] of history.entries()) {
    const lean = withoutResults(message)
    if (lean === message) continue
    size += sizeOf(lean) - sizeOf(message)
    history[index] = lean
    if (size <= chatBytes) return fitted({ ...chat, history })
  }
  const cap = chatBytes - sizeOf({ ...chat, history: [], answers: [] })
  const compact = cap > 0 ? fitModel({ ...chat, history }, cap) : undefined
  if (compact !== undefined) return compact
  const visible = withoutModel(chat)
  let left = sizeOf(visible)
  let first = 0
  while (visible.exchanges.length - first > 1 && left > chatBytes) {
    left -= sizeOf(visible.exchanges[first]) + 1
    first += 1
  }
  return { ...visible, exchanges: visible.exchanges.slice(first) }
}

function withoutModel({ requestAt: _, ...chat }: SavedChat): SavedChat {
  return { ...chat, history: [], answers: [] }
}

export function savedChat(
  chat: AiraChat,
  at: { readonly id: string; readonly started: number; readonly updated: number; readonly notifyAsked?: true },
): SavedChat {
  const first = chat.exchanges[0]
  const asked = first?.asked || first?.files?.[0]?.name || ""
  return fitted({
    id: at.id,
    deck: chat.deck,
    title: chatTitle(asked),
    asked,
    started: at.started,
    updated: at.updated,
    ...(at.notifyAsked === true ? { notifyAsked: true } : {}),
    history: chat.history.map((message) => withoutFiles(sentWithoutScreenshots(message))),
    ...(chat.requestAt === undefined ? {} : { requestAt: chat.requestAt }),
    answers: [...chat.answers, ...openCalls(chat)].map(withoutScreenshots),
    exchanges: chat.exchanges,
  })
}

export const closedSources =
  "The source files from this message are unavailable after reopening the chat. Ask for them again if needed."

function withoutFiles(message: ModelMessage): ModelMessage {
  if (message.role !== "user" || typeof message.content === "string") return message
  if (!message.content.some((block) => block.type === "image" || block.type === "document")) return message

  const target = message.content.find((block) => block.type === "text" && block.text.startsWith(airaTargetPrefix))
  const original = message.content.find((block) => block.type === "text" && block !== target)
  const text = original?.type !== "text" ? closedSources : `${closedSources}\n\n${original.text}`.slice(0, airaTextCap)
  const answers = toolAnswers(message)
  const context = target === undefined ? answers : [...answers, target]
  return { role: "user", content: context.length === 0 ? text : [...context, { type: "text", text }] }
}

function openCalls(chat: AiraChat): readonly ToolAnswer[] {
  const last = chat.history.at(-1)
  if (last?.role !== "assistant" || !Array.isArray(last.content)) return []
  const answered = new Set(chat.answers.map((answer) => answer.tool_use_id))
  return last.content.flatMap((block): ToolAnswer[] =>
    block.type === "tool_use" && !answered.has(block.id)
      ? [{ type: "tool_result", tool_use_id: block.id, content: closedAnswer, is_error: true }]
      : [],
  )
}

export function restoredChat(saved: SavedChat): AiraChat {
  const chat: AiraChat = {
    ...airaChat(saved.deck),
    history: saved.history,
    ...(saved.requestAt === undefined ? {} : { requestAt: saved.requestAt }),
    answers: saved.answers,
    exchanges: saved.exchanges,
  }
  const settled = { ...chat, answers: [...chat.answers, ...openCalls(chat)] }
  return chat.exchanges.at(-1)?.end === "working"
    ? airaStep(settled, { type: "end", end: "stopped", pageClosed: true })
    : settled
}

export function newestOfEach(chats: readonly SavedChat[]): readonly SavedChat[] {
  const newest = new Map<string, SavedChat>()
  for (const chat of chats) {
    const known = newest.get(chat.id)
    if (known === undefined || chat.updated > known.updated) newest.set(chat.id, chat)
  }
  return [...newest.values()]
}

export function droppedChats(chats: readonly SavedChat[], open: string): readonly string[] {
  const others = [...chats].filter((chat) => chat.id !== open).sort((one, two) => two.updated - one.updated)
  return others.slice(chatsKept - 1).map((chat) => chat.id)
}

export function saveStep(
  queue: SaveQueue,
  event: SaveEvent,
): { readonly queue: SaveQueue; readonly write: SavedChat | null } {
  if (event.type === "changed") {
    if (!queue.writing) return { queue: { writing: true, next: [] }, write: event.chat }
    const next = [...queue.next.filter((chat) => chat.id !== event.chat.id), event.chat]
    return { queue: { writing: true, next }, write: null }
  }
  const [first, ...rest] = queue.next
  if (first !== undefined) return { queue: { writing: true, next: rest }, write: first }
  return { queue: { writing: false, next: [] }, write: null }
}

const detailCap = 600

function readStep(raw: unknown): AiraStep | undefined {
  const step = fieldsOf(raw)
  if (step === undefined) return undefined
  if (step.kind === "text" && typeof step.text === "string") return { kind: "text", text: step.text }
  if (step.kind === "added" && typeof step.text === "string") {
    const target = readAiraTarget(step.target)
    return { kind: "added", text: step.text, ...(target === undefined ? {} : { target }) }
  }
  if (step.kind === "question" && typeof step.id === "string") {
    const held = step.held === true
    const question = readAiraQuestion(step.question)
    if (question === undefined) return undefined
    return {
      kind: "question",
      id: step.id,
      question,
      ...(typeof step.answer === "string" ? { answer: step.answer } : {}),
      ...(held ? { held } : {}),
      ...(held && typeof step.detail === "string" && step.detail.length <= detailCap ? { detail: step.detail } : {}),
    }
  }
  if (
    step.kind === "tool" &&
    typeof step.id === "string" &&
    typeof step.name === "string" &&
    typeof step.state === "string" &&
    toolStates.has(step.state)
  ) {
    const bakedLayouts = stringList(step.bakedLayouts)
    const summary = stepSummary(step.summary)
    const read = {
      kind: "tool",
      id: step.id,
      name: step.name,
      state: step.state as ToolState,
      ...(summary === undefined ? {} : { summary }),
      ...(step.redo === true ? { redo: true as const } : {}),
      ...(bakedLayouts.length === 0 ? {} : { bakedLayouts }),
    } as const
    if (typeof step.refusal !== "string") return read
    const fontIssue = step.refusal === "fonts" ? readFontIssue(step.fontIssue) : undefined
    return { ...read, refusal: step.refusal, ...(fontIssue === undefined ? {} : { fontIssue }) }
  }
  if (step.kind === "retry") return { kind: "retry" }
  return undefined
}

function readExchange(raw: unknown): AiraExchange | undefined {
  const exchange = fieldsOf(raw)
  if (exchange === undefined || typeof exchange.asked !== "string" || !Array.isArray(exchange.steps)) return undefined
  if (typeof exchange.end !== "string" || !ends.has(exchange.end) || !Array.isArray(exchange.runs)) return undefined
  const steps = exchange.steps.filter((step) => fieldsOf(step)?.kind !== "review").map(readStep)
  const runs = exchange.runs.filter((run): run is string => typeof run === "string")
  if (steps.some((step) => step === undefined) || runs.length !== exchange.runs.length) return undefined
  const names = (raw: unknown) =>
    Array.isArray(raw) ? raw.filter((layer): layer is string => typeof layer === "string") : []
  const kept = names(exchange.kept)
  const later = names(exchange.later)
  const left = names(exchange.left)
  const waiting = names(exchange.waiting)
  const others = readOthers(exchange.others)
  const run = readAiraRun(exchange.run)
  const files = readFiles(exchange.files)
  const target = readAiraTarget(exchange.target)
  const read: AiraExchange = { asked: exchange.asked, steps: steps as AiraStep[], end: exchange.end as AiraEnd, runs }
  return {
    ...read,
    ...(files.length === 0 ? {} : { files }),
    ...(run === undefined ? {} : { run }),
    ...(run !== undefined && exchange.unplanned === true ? { unplanned: true } : {}),
    ...(target === undefined ? {} : { target }),
    ...(exchange.pickedUp === true ? { pickedUp: true } : {}),
    ...(exchange.end === "stopped" && exchange.pageClosed === true ? { pageClosed: true } : {}),
    ...(exchange.undoRefused === true ? { undoRefused: true } : {}),
    ...(exchange.undoFailed === true || exchange.undoFailed === "size" || exchange.undoFailed === "expired"
      ? { undoFailed: exchange.undoFailed }
      : {}),
    ...(kept.length === 0 ? {} : { kept }),
    ...(later.length === 0 ? {} : { later }),
    ...(left.length === 0 ? {} : { left }),
    ...(waiting.length === 0 ? {} : { waiting }),
    ...(others.length === 0 ? {} : { others }),
  }
}

function readOthers(raw: unknown): readonly OtherFile[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((value): OtherFile[] => {
    const { deck, run, rev, closed } = fieldsOf(value) ?? {}
    if (typeof deck !== "string" || typeof run !== "string" || typeof rev !== "number") return []
    return [{ deck, run, rev, ...(closed === true ? { closed } : {}) }]
  })
}

function readFiles(raw: unknown): readonly AttachmentDetails[] {
  if (!Array.isArray(raw)) return []
  return raw.slice(0, airaFileCap).flatMap((value): AttachmentDetails[] => {
    const file = fieldsOf(value)
    if (file === undefined || (file.kind !== "image" && file.kind !== "document")) return []
    const { name, bytes, kind } = file
    if (typeof name !== "string" || name.trim() === "" || name.length > airaFilenameCap) return []
    if (typeof bytes !== "number" || !Number.isSafeInteger(bytes) || bytes < 0) return []
    return [{ name, bytes, kind }]
  })
}

function readModel(
  deck: string,
  history: unknown,
  answers: unknown,
): { readonly history: readonly ModelMessage[]; readonly answers: readonly ToolAnswer[] } {
  const none = { history: [], answers: [] }
  if (!Array.isArray(history) || !Array.isArray(answers)) return none
  if (history.length === 0) return none
  const probe = {
    role: "user",
    content: answers.length === 0 ? "probe" : [...answers, { type: "text", text: "probe" }],
  }
  const read = readTurn({ deck, messages: [...history, probe] })
  if (!read.ok) return none
  return { history: read.messages.slice(0, -1), answers: toolAnswers(read.messages.at(-1)) }
}

function toolAnswers(message: ModelMessage | undefined): readonly ToolAnswer[] {
  if (message?.role !== "user" || typeof message.content === "string") return []
  return message.content.filter((block) => block.type === "tool_result")
}

export function readSavedChat(raw: unknown, deck: string): SavedChat | undefined {
  const chat = fieldsOf(raw)
  if (chat === undefined || chat.deck !== deck || typeof chat.id !== "string" || chat.id === "") return undefined
  if (typeof chat.title !== "string" || typeof chat.asked !== "string") return undefined
  if (typeof chat.started !== "number" || typeof chat.updated !== "number" || !Array.isArray(chat.exchanges)) {
    return undefined
  }
  const exchanges = chat.exchanges.map(readExchange)
  if (exchanges.length === 0 || exchanges.some((exchange) => exchange === undefined)) return undefined
  const model = readModel(deck, chat.history, chat.answers)
  const requestAt = chat.requestAt
  const hasRequest =
    model.history.length > 0 &&
    typeof requestAt === "number" &&
    Number.isInteger(requestAt) &&
    requestAt >= 0 &&
    requestAt % 2 === 0 &&
    requestAt <= model.history.length
  return {
    id: chat.id,
    deck,
    title: chatTitle(chat.asked),
    asked: chat.asked,
    started: chat.started,
    updated: chat.updated,
    ...(chat.notifyAsked === true ? { notifyAsked: true } : {}),
    ...model,
    ...(hasRequest ? { requestAt } : {}),
    exchanges: exchanges as AiraExchange[],
  }
}
