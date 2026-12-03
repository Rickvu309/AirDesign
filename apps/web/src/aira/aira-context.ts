import {
  catalog,
  projectTools,
  airaAskTool,
  airaBodyCap,
  airaMessageCap,
  airaPlanTool,
  airaWordBytes,
  type AiraRunContext,
  type ModelMessage,
  type SourceBlock,
  type Run,
  type ToolAnswer,
  airaTargetPrefix,
} from "@airdesign/catalog"
import type { AiraRequest } from "@/aira/aira-target"
import { cappedScreenshots } from "@/aira/aira-answers"
import { unfinished } from "@/aira/aira-run"

const referenceTools = new Set(
  projectTools(catalog)
    .filter((tool) => tool.readOnlyHint)
    .map((tool) => tool.name),
)

type IndexedMessage = { readonly at: number; readonly message: ModelMessage }

const resultTooLarge = "This tool result was too large to send. Read the deck in smaller pieces."
export const continueRequest =
  "Continue the request from where you left off. Keep completed edits and resend any unfinished tool call with its full input."

export function userMessage(
  given: readonly ToolAnswer[],
  request: AiraRequest | undefined,
  sources: readonly SourceBlock[] = [],
): ModelMessage {
  const answers = cappedScreenshots(given)
  const target = request?.target
  const text = request?.text ?? ""
  if (answers.length === 0 && sources.length === 0 && target === undefined) return { role: "user", content: text }
  const context =
    target === undefined
      ? []
      : [
          {
            type: "text" as const,
            text: `${airaTargetPrefix}${JSON.stringify({ slides: target.slides, layers: target.layers })}`,
          },
        ]
  const instruction = text === "" ? [] : [{ type: "text" as const, text }]
  return { role: "user", content: [...answers, ...sources, ...context, ...instruction] }
}

function hasInstructions(message: ModelMessage): boolean {
  return (
    message.role === "user" &&
    (typeof message.content === "string"
      ? message.content !== continueRequest
      : message.content.some(
          (block) => block.type !== "tool_result" && (block.type !== "text" || block.text !== continueRequest),
        ))
  )
}

function resultBytes(answer: ToolAnswer): number {
  return airaWordBytes([{ role: "user", content: [answer] }])
}

function acceptedCall(name: string, reply: ModelMessage, answer: ModelMessage | undefined): boolean {
  if (reply.role !== "assistant" || answer?.role !== "user" || typeof answer.content === "string") return false
  const results = answer.content
  return reply.content.some(
    (call) =>
      call.type === "tool_use" &&
      call.name === name &&
      (name !== airaPlanTool.name || "brief" in call.input) &&
      results.some((result) => result.type === "tool_result" && result.tool_use_id === call.id && !result.is_error),
  )
}

function referenceReads(reply: ModelMessage, answer: ModelMessage | undefined): readonly string[] {
  if (reply.role !== "assistant" || answer?.role !== "user" || typeof answer.content === "string") return []
  const results = answer.content
  return reply.content.flatMap((call) =>
    call.type === "tool_use" &&
    referenceTools.has(call.name) &&
    results.some((result) => result.type === "tool_result" && result.tool_use_id === call.id && !result.is_error)
      ? [`${call.name} ${JSON.stringify(call.input)}`]
      : [],
  )
}

function newestReads(messages: readonly ModelMessage[], requestAt: number): ReadonlySet<number> {
  const read = new Set<string>()
  const newest = new Set<number>()
  for (let at = messages.length - 2; at > requestAt; at -= 1) {
    const reply = messages[at]
    if (reply === undefined) continue
    const unread = referenceReads(reply, messages[at + 1]).filter((key) => !read.has(key))
    for (const key of unread) read.add(key)
    if (unread.length > 0) newest.add(at)
  }
  return newest
}

function fitToolResults(messages: IndexedMessage[], bytes: number, cap: number): number {
  const results = messages.flatMap(({ message }, index) =>
    message.role !== "user" || typeof message.content === "string"
      ? []
      : message.content.flatMap((block, at) => {
          if (block.type !== "tool_result") return []
          const trimmed = { ...block, content: resultTooLarge }
          const saving = resultBytes(block) - resultBytes(trimmed)
          return saving <= 0 ? [] : [{ index, at, trimmed, saving }]
        }),
  )
  for (const { index, at, trimmed, saving } of results.sort((one, two) => two.saving - one.saving)) {
    if (bytes <= cap) break
    const entry = messages[index]
    const message = entry?.message
    if (entry === undefined || message?.role !== "user" || typeof message.content === "string") continue
    const content = [...message.content]
    content[at] = trimmed
    messages[index] = { ...entry, message: { ...message, content } }
    bytes -= saving
  }
  return bytes
}

export function turnContext(
  history: readonly ModelMessage[],
  sent: ModelMessage,
  requestAt: number,
  cap = airaBodyCap,
): { readonly messages: readonly ModelMessage[]; readonly requestAt: number } | undefined {
  const messages = [...history, sent]
  if (messages.length <= airaMessageCap && airaWordBytes(messages) <= cap) return { messages, requestAt }

  const first = messages[0]
  if (first === undefined) return undefined
  const kept: IndexedMessage[] = [{ at: 0, message: first }]
  const older: { at: number; reply: ModelMessage; answer: ModelMessage }[] = []
  const planAt = messages.findLastIndex(
    (message, at) => at > requestAt && acceptedCall(airaPlanTool.name, message, messages[at + 1]),
  )
  const reads = newestReads(messages, requestAt)
  for (let at = 1; at < messages.length; at += 2) {
    const reply = messages[at]
    const answer = messages[at + 1]
    if (reply === undefined || answer === undefined) break
    const active = at + 1 === requestAt || (at + 1 > requestAt && hasInstructions(answer))
    const question = at >= requestAt && acceptedCall(airaAskTool.name, reply, answer)
    if (active || question || reads.has(at) || at === planAt || at + 1 === history.length) {
      kept.push({ at, message: reply }, { at: at + 1, message: answer })
    } else {
      older.push({ at, reply, answer })
    }
  }
  if (kept.length > airaMessageCap) return undefined
  let bytes = airaWordBytes(kept.map((entry) => entry.message))
  if (bytes > cap) bytes = fitToolResults(kept, bytes, cap)
  if (bytes > cap) return undefined

  for (const { at, reply, answer } of older.reverse()) {
    const next = bytes + airaWordBytes([reply, answer]) - 1
    if (kept.length + 2 > airaMessageCap || next > cap) break
    kept.push({ at, message: reply }, { at: at + 1, message: answer })
    bytes = next
  }
  kept.sort((one, two) => one.at - two.at)
  return {
    messages: kept.map((entry) => entry.message),
    requestAt: kept.findIndex((entry) => entry.at === requestAt),
  }
}

export function runTurnContext(
  history: readonly ModelMessage[],
  sent: ModelMessage,
  requestAt: number,
  run: Run,
): { readonly messages: readonly ModelMessage[]; readonly runContext: AiraRunContext } | undefined {
  const current = run.rows.find(unfinished)
  const outline = run.rows.map(({ key, title, job, evidence, block }) =>
    block !== undefined
      ? [key, title, job, evidence ?? "", block]
      : evidence !== undefined
        ? [key, title, job, evidence]
        : [key, title, job],
  )
  const rows = run.rows
    .filter((row) => row.state !== "planned" || row.slide !== undefined)
    .map(({ key, state, slide, problems, reason }) =>
      [
        key,
        state === "done" ? "+" : state === "checking" ? "?" : state === "left" ? "-" : "planned",
        slide ?? "",
        problems?.length ? problems.slice(0, 3).map((problem) => problem.slice(0, 160)) : reason ? [] : undefined,
        reason,
      ].filter((value) => value !== undefined),
    )
  const failures = run.rows
    .filter((row) => row.attempts > 0)
    .sort((one, two) => Number(two === current) - Number(one === current))
    .slice(0, 5)
    .map(({ key, attempts }) => [key, attempts])
  const runContext: AiraRunContext = {
    outline: `Run brief: ${JSON.stringify(run.brief)}\nSlide outline [key, title, job, evidence, kit block]: ${JSON.stringify(outline)}`,
    progress: [
      `Run progress [key, state (+ done, ? checking, - left), slide ID, last problems, reason left]. Unlisted rows are planned. ${JSON.stringify(rows)}`,
      ...(current === undefined ? [] : [`Current row: ${JSON.stringify(current.key)}`]),
      ...(failures.length === 0 ? [] : [`Failed attempts [key, count]: ${JSON.stringify(failures)}`]),
    ].join("\n"),
  }
  const exchange = requestOnward(history, requestAt)
  const contextBytes = airaWordBytes([], runContext) - airaWordBytes([])
  const context = turnContext(exchange, sent, 0, airaBodyCap - contextBytes)
  return context === undefined ? undefined : { messages: context.messages, runContext }
}

function requestOnward(history: readonly ModelMessage[], requestAt: number): readonly ModelMessage[] {
  const request = history[requestAt]
  if (request === undefined) return []
  if (request.role !== "user" || typeof request.content === "string") return history.slice(requestAt)
  const content = request.content.filter((block) => block.type !== "tool_result")
  const opening = content.length > 0 ? { role: "user" as const, content } : history[0]
  return opening === undefined ? [] : [opening, ...history.slice(requestAt + 1)]
}

export function conversationContext(
  history: readonly ModelMessage[],
  sent: ModelMessage,
  requestAt: number,
  run: Run | undefined,
) {
  const stored = turnContext(history, sent, requestAt)
  if (stored === undefined) return undefined
  const request = run === undefined ? { messages: stored.messages } : runTurnContext(history, sent, requestAt, run)
  return request === undefined ? undefined : { request, stored }
}
