import {
  airaBodyCap,
  airaMessageCap,
  airaPlanTool,
  airaWordBytes,
  type ModelMessage,
  type SourceBlock,
  type ToolAnswer,
} from "@airdesign/catalog"
import { cappedScreenshots } from "@/aira/aira-answers"

type IndexedMessage = { readonly at: number; readonly message: ModelMessage }

const resultTooLarge = "This tool result was too large to send. Read the deck in smaller pieces."
export const continueRequest =
  "Continue the request from where you left off. Keep completed edits and resend any unfinished tool call with its full input."

export function userMessage(
  given: readonly ToolAnswer[],
  text: string | undefined,
  sources: readonly SourceBlock[] = [],
): ModelMessage {
  const answers = cappedScreenshots(given)
  if (answers.length === 0 && sources.length === 0) return { role: "user", content: text ?? "" }
  return {
    role: "user",
    content:
      text === undefined || text === "" ? [...answers, ...sources] : [...answers, ...sources, { type: "text", text }],
  }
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

function acceptedPlan(reply: ModelMessage, answer: ModelMessage | undefined): boolean {
  if (reply.role !== "assistant" || answer?.role !== "user" || typeof answer.content === "string") return false
  const results = answer.content
  return reply.content.some(
    (call) =>
      call.type === "tool_use" &&
      call.name === airaPlanTool.name &&
      "brief" in call.input &&
      results.some((result) => result.type === "tool_result" && result.tool_use_id === call.id && !result.is_error),
  )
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
  const planAt = messages.findLastIndex((message, at) => at > requestAt && acceptedPlan(message, messages[at + 1]))
  for (let at = 1; at < messages.length; at += 2) {
    const reply = messages[at]
    const answer = messages[at + 1]
    if (reply === undefined || answer === undefined) break
    const active = at + 1 === requestAt || (at + 1 > requestAt && hasInstructions(answer))
    if (active || at === planAt || at + 1 === history.length) {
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
