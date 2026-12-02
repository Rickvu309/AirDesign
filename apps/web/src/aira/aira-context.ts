import {
  airaAskTool,
  airaBodyCap,
  airaMessageCap,
  airaPlanTool,
  airaWordBytes,
  readAiraQuestion,
  screenshotsIn,
  type AiraRunContext,
  type ModelMessage,
  type SourceBlock,
  type ResultBlock,
  type Run,
  type ToolAnswer,
  airaTargetPrefix,
} from "@airdesign/catalog"
import type { AiraRequest } from "@/aira/aira-target"
import { cappedScreenshots } from "@/aira/aira-answers"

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

function fitToolResults(messages: IndexedMessage[], bytes: number, cap: number, keepScreenshot = false): number {
  const results = messages.flatMap(({ message }, index) =>
    message.role !== "user" || typeof message.content === "string"
      ? []
      : message.content.flatMap((block, at) => {
          if (block.type !== "tool_result") return []
          const images =
            typeof block.content === "string" || !keepScreenshot
              ? []
              : block.content.filter((part) => part.type === "image")
          const content: ToolAnswer["content"] =
            images.length === 0 ? resultTooLarge : [{ type: "text", text: resultTooLarge }, ...images]
          const trimmed = { ...block, content }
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
  for (let at = 1; at < messages.length; at += 2) {
    const reply = messages[at]
    const answer = messages[at + 1]
    if (reply === undefined || answer === undefined) break
    const active = at + 1 === requestAt || (at + 1 > requestAt && hasInstructions(answer))
    const question = at >= requestAt && acceptedCall(airaAskTool.name, reply, answer)
    if (active || question || at === planAt || at + 1 === history.length) {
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

function personInstructions(message: ModelMessage, reply?: ModelMessage): readonly string[] {
  if (message.role !== "user") return []
  if (typeof message.content === "string") return message.content === continueRequest ? [] : [message.content]
  const calls = reply?.role === "assistant" ? reply.content : []
  return message.content.flatMap((block) => {
    if (block.type === "text") return block.text === continueRequest ? [] : [block.text]
    if (block.type !== "tool_result" || block.is_error || typeof block.content !== "string") return []
    const call = calls.find(
      (call) => call.type === "tool_use" && call.name === airaAskTool.name && call.id === block.tool_use_id,
    )
    const question = call?.type === "tool_use" ? readAiraQuestion(call.input) : undefined
    return question === undefined ? [] : [`${question.question}\n${block.content}`]
  })
}

function onlyNewestScreenshot(message: ModelMessage): ModelMessage {
  if (message.role !== "user" || typeof message.content === "string") return message
  let remaining = screenshotsIn([message]).length
  if (remaining <= 1) return message
  return {
    ...message,
    content: message.content.map((block) => {
      if (block.type !== "tool_result" || typeof block.content === "string") return block
      const content = block.content.filter((part) => part.type !== "image" || --remaining === 0)
      return { ...block, content: content.length === 0 ? "" : content }
    }),
  }
}

export function runTurnContext(
  history: readonly ModelMessage[],
  sent: ModelMessage,
  requestAt: number,
  run: Run,
  latest?: Extract<ResultBlock, { type: "image" }>,
): { readonly messages: readonly ModelMessage[]; readonly runContext: AiraRunContext } | undefined {
  const opening = history[requestAt]
  const sourceOpening =
    opening?.role === "user" &&
    typeof opening.content !== "string" &&
    opening.content.some((block) => block.type === "document" || block.type === "image")
      ? { role: "user" as const, content: opening.content.filter((block) => block.type !== "tool_result") }
      : undefined
  const first = sourceOpening ?? history[0] ?? sent
  const reply = history.at(-1)
  const current = run.rows.find((row) => row.state === "checking") ?? run.rows.find((row) => row.state === "planned")
  const recent = onlyNewestScreenshot(sent)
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
  const start = Math.max(1, requestAt + Number(sourceOpening !== undefined))
  const instructions = history
    .slice(start, -1)
    .flatMap((message, offset) => personInstructions(message, history[start + offset - 1]))
  const runContext: AiraRunContext = {
    outline: `Run brief: ${JSON.stringify(run.brief)}\nSlide outline [key, title, job, evidence, kit block]: ${JSON.stringify(outline)}`,
    progress: [
      `Run progress [key, state (+ done, ? checking, - left), slide ID, last problems, reason left]. Unlisted rows are planned. ${JSON.stringify(rows)}`,
      ...(current === undefined ? [] : [`Current row: ${JSON.stringify(current.key)}`]),
      ...(failures.length === 0 ? [] : [`Failed attempts [key, count]: ${JSON.stringify(failures)}`]),
      ...(instructions.length === 0 ? [] : [`Earlier instructions from the person:\n${instructions.join("\n")}`]),
    ].join("\n"),
    ...(latest === undefined || screenshotsIn([recent]).length > 0 ? {} : { screenshot: latest }),
  }
  const planSaved =
    reply?.role === "assistant" &&
    reply.content.length === 1 &&
    acceptedCall(airaPlanTool.name, reply, recent) &&
    personInstructions(recent).length === 0
  const messages = reply === undefined || planSaved ? [first] : [first, reply, recent]
  const kept = messages.map((message, at) => ({ at, message }))
  const bytes = airaWordBytes(messages, runContext)
  const fitted = bytes <= airaBodyCap ? bytes : fitToolResults(kept, bytes, airaBodyCap, true)
  if (fitted > airaBodyCap) return undefined
  return { messages: kept.map(({ message }) => message), runContext }
}

export function conversationContext(
  history: readonly ModelMessage[],
  sent: ModelMessage,
  requestAt: number,
  run: Run | undefined,
  screenshot: AiraRunContext["screenshot"],
) {
  const stored = turnContext(history, sent, requestAt)
  if (stored === undefined) return undefined
  const request =
    run === undefined ? { messages: stored.messages } : runTurnContext(history, sent, requestAt, run, screenshot)
  return request === undefined ? undefined : { request, stored }
}
