import { bytesOf } from "@airdesign/doom"
import { airaPlanTool, readReviewPlan, type ReviewPlan } from "./aira-plan.js"
import { airaAskTool } from "./aira-ask.js"
import { catalog, projectTools, toolInputSchema } from "./catalog.js"
import { inlinedSchema } from "./shared-schema.js"
import { screenshotBytes, screenshotType } from "./slide-screenshots-wire.js"
import { deckPattern, readDeckId, type DeckId } from "./wire.js"

export const airaBodyCap = 262_144
export const airaTextCap = 8000
export const airaFileCap = 5
export const airaSourceBytes = 100_000
export const airaFilenameCap = 160
export const airaTargetPrefix = "Selected edit target (stable IDs): "
export const airaMessageCap = 199
export const airaScreenshotCap = 10
export const airaScreenshotBytes = 730_000
export const screenshotNotFitted =
  "This slide's screenshot did not fit in one turn. Ask for a screenshot of this slide alone to see it."
export const screenshotTokenCeiling = 1_600
export const screenshotLeftOut = "A screenshot was here. Ask for a screenshot again to see the slide now."

export type TextBlock = { readonly type: "text"; readonly text: string }

export type ToolCall = {
  readonly type: "tool_use"
  readonly id: string
  readonly name: string
  readonly input: Readonly<Record<string, unknown>>
}

export type ReplyBlock =
  | TextBlock
  | ToolCall
  | { readonly type: "thinking"; readonly thinking: string; readonly signature: string }
  | { readonly type: "redacted_thinking"; readonly data: string }

export type ImageBlock = {
  readonly type: "image"
  readonly source: { readonly type: "base64"; readonly media_type: typeof screenshotType; readonly data: string }
}

export type ResultBlock = TextBlock | ImageBlock

const sourcePictureTypes = ["image/png", "image/jpeg", "image/webp"] as const

export type SourceBlock =
  | {
      readonly type: "document"
      readonly title: string
      readonly source: { readonly type: "text"; readonly media_type: "text/plain"; readonly data: string }
    }
  | {
      readonly type: "image"
      readonly source: {
        readonly type: "base64"
        readonly media_type: (typeof sourcePictureTypes)[number]
        readonly data: string
      }
    }

type UserBlock = ToolAnswer | TextBlock | SourceBlock

export type ToolAnswer = {
  readonly type: "tool_result"
  readonly tool_use_id: string
  readonly content: string | readonly ResultBlock[]
  readonly is_error?: boolean
}

export type ModelMessage =
  | { readonly role: "user"; readonly content: string | readonly UserBlock[] }
  | { readonly role: "assistant"; readonly content: readonly ReplyBlock[] }

export type ModelInput = ModelMessage | { readonly role: "user"; readonly content: readonly ResultBlock[] }

export type ReviewRequest = Readonly<ReviewPlan> & {
  readonly batches: readonly { readonly keys: readonly string[]; readonly image: ImageBlock }[]
}

export type ModelTool = {
  readonly name: string
  readonly description: string
  readonly input_schema: Readonly<Record<string, unknown>>
}

export type AiraRunContext = {
  readonly outline: string
  readonly progress: string
  readonly screenshot?: Extract<ResultBlock, { type: "image" }>
}

export type TurnRead =
  | {
      readonly ok: true
      readonly deck: DeckId
      readonly messages: readonly ModelMessage[]
      readonly ask: string | undefined
      readonly runContext?: AiraRunContext
    }
  | { readonly ok: false }

export type StopCall = { readonly deck: DeckId; readonly once: string }

export type StopRead = { readonly ok: true; readonly ask: string; readonly call?: StopCall } | { readonly ok: false }

export const airaTools: readonly ModelTool[] = [
  ...projectTools(catalog).map((tool) => ({
    name: tool.name,
    description: tool.description,
    input_schema: inlinedSchema(toolInputSchema(tool.op)),
  })),
  airaPlanTool,
  airaAskTool,
]

const toolNames: ReadonlySet<string> = new Set(airaTools.map((tool) => tool.name))
const toolId = /^[A-Za-z0-9_-]{1,128}$/
const askId = /^[A-Za-z0-9_-]{1,64}$/
const base64 = /^[A-Za-z0-9+/]+={0,2}$/

function fieldsOf(raw: unknown): Record<string, unknown> | undefined {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return undefined
  return raw as Record<string, unknown>
}

function named(raw: Record<string, unknown>, required: readonly string[], optional: readonly string[] = []): boolean {
  const keys = Object.keys(raw)
  return (
    required.every((key) => keys.includes(key)) && keys.every((key) => required.includes(key) || optional.includes(key))
  )
}

function personText(raw: unknown): raw is string {
  return typeof raw === "string" && raw.trim().length > 0 && raw.length <= airaTextCap
}

function replyBlock(raw: unknown): ReplyBlock | undefined {
  const block = fieldsOf(raw)
  if (block === undefined) return undefined
  if (block.type === "text" && named(block, ["type", "text"])) {
    return typeof block.text === "string" && block.text.length > 0 ? { type: "text", text: block.text } : undefined
  }
  if (block.type === "thinking" && named(block, ["type", "thinking", "signature"])) {
    if (typeof block.thinking !== "string" || typeof block.signature !== "string") return undefined
    return { type: "thinking", thinking: block.thinking, signature: block.signature }
  }
  if (block.type === "redacted_thinking" && named(block, ["type", "data"])) {
    return typeof block.data === "string" ? { type: "redacted_thinking", data: block.data } : undefined
  }
  if (block.type !== "tool_use" || !named(block, ["type", "id", "name", "input"])) return undefined
  const input = fieldsOf(block.input)
  if (typeof block.id !== "string" || !toolId.test(block.id) || input === undefined) return undefined
  if (typeof block.name !== "string" || !toolNames.has(block.name)) return undefined
  return { type: "tool_use", id: block.id, name: block.name, input }
}

function imageBlock(raw: Record<string, unknown>): ImageBlock | undefined {
  const source = fieldsOf(raw.source)
  if (!named(raw, ["type", "source"]) || source === undefined || !named(source, ["type", "media_type", "data"])) {
    return undefined
  }
  const { data } = source
  if (source.type !== "base64" || source.media_type !== screenshotType) return undefined
  if (typeof data !== "string" || data.length === 0 || data.length > screenshotBytes || !base64.test(data))
    return undefined
  return { type: "image", source: { type: "base64", media_type: screenshotType, data } }
}

function resultBlock(raw: unknown, screenshots: boolean): ResultBlock | undefined {
  const block = fieldsOf(raw)
  if (block?.type === "text" && named(block, ["type", "text"]))
    return typeof block.text === "string" && block.text.length > 0 ? { type: "text", text: block.text } : undefined
  return block?.type === "image" && screenshots ? imageBlock(block) : undefined
}

function resultContent(raw: unknown, screenshots: boolean): ToolAnswer["content"] | undefined {
  if (typeof raw === "string") return raw
  if (!Array.isArray(raw) || raw.length === 0) return undefined
  const blocks = raw.map((block) => resultBlock(block, screenshots))
  return blocks.every((block) => block !== undefined) ? blocks : undefined
}

function toolAnswer(raw: unknown, id: string, screenshots: boolean): ToolAnswer | undefined {
  const block = fieldsOf(raw)
  if (block?.type !== "tool_result" || !named(block, ["type", "tool_use_id", "content"], ["is_error"])) return undefined
  const content = resultContent(block.content, screenshots)
  if (block.tool_use_id !== id || content === undefined) return undefined
  if (block.is_error === undefined) return { type: "tool_result", tool_use_id: id, content }
  if (typeof block.is_error !== "boolean") return undefined
  return { type: "tool_result", tool_use_id: id, content, is_error: block.is_error }
}

function screenshotsOf(answer: ToolAnswer): readonly ImageBlock[] {
  return typeof answer.content === "string" ? [] : answer.content.filter((block) => block.type === "image")
}

export function screenshotsIn(messages: readonly ModelInput[]): readonly ImageBlock[] {
  return messages.flatMap((message) =>
    message.role === "user" && typeof message.content !== "string"
      ? message.content.flatMap((block) => (block.type === "tool_result" ? screenshotsOf(block) : []))
      : [],
  )
}

export function airaWordBytes(messages: readonly ModelInput[], runContext?: AiraRunContext): number {
  return (
    bytesOf(JSON.stringify(messages)) -
    screenshotsIn(messages).reduce((total, { source }) => total + source.data.length, 0) +
    (runContext === undefined
      ? 0
      : bytesOf(JSON.stringify(runContext)) - (runContext.screenshot?.source.data.length ?? 0))
  )
}

export function airaInputBytes(messages: readonly ModelInput[], runContext?: AiraRunContext): number {
  return (
    airaWordBytes(messages, runContext) +
    messages.reduce((total, message) => {
      if (message.role !== "user" || typeof message.content === "string") return total
      return message.content.reduce(
        (bytes, block) => bytes + (block.type === "image" ? 5_000 - block.source.data.length : 0),
        total,
      )
    }, 0)
  )
}

export function sourceBytes(sources: readonly SourceBlock[]): number {
  return bytesOf(JSON.stringify(sources))
}

export function sentWithoutScreenshots(message: ModelMessage): ModelMessage {
  if (message.role !== "user" || typeof message.content === "string") return message
  return {
    ...message,
    content: message.content.map((block) => (block.type === "tool_result" ? withoutScreenshots(block) : block)),
  }
}

export function withoutScreenshots(answer: ToolAnswer): ToolAnswer {
  if (screenshotsOf(answer).length === 0 || typeof answer.content === "string") return answer
  const content = answer.content.map((block): ResultBlock =>
    block.type === "image" ? { type: "text", text: screenshotLeftOut } : block,
  )
  return { ...answer, content }
}

function added(raw: unknown, target: boolean): TextBlock | undefined {
  const block = fieldsOf(raw)
  if (block?.type !== "text" || !named(block, ["type", "text"]) || typeof block.text !== "string") return undefined
  const text = block.text
  if (target ? !text.startsWith(airaTargetPrefix) || text.length > airaBodyCap : !personText(text)) return undefined
  return { type: "text", text }
}

function sourceBlock(raw: unknown): SourceBlock | undefined {
  const block = fieldsOf(raw)
  const source = fieldsOf(block?.source)
  if (block === undefined || source === undefined || !named(source, ["type", "media_type", "data"])) return undefined
  const { data } = source
  if (typeof data !== "string" || data.length > airaSourceBytes) return undefined
  if (block.type === "document" && named(block, ["type", "title", "source"])) {
    const { title } = block
    if (typeof title !== "string" || title.trim() === "" || title.length > airaFilenameCap) return undefined
    if (source.type !== "text" || source.media_type !== "text/plain" || data.trim() === "") return undefined
    return { type: "document", title, source: { type: "text", media_type: "text/plain", data } }
  }
  if (block.type !== "image" || !named(block, ["type", "source"]) || source.type !== "base64") return undefined
  const mediaType = sourcePictureTypes.find((type) => type === source.media_type)
  if (mediaType === undefined || data.length % 4 !== 0 || !base64.test(data)) return undefined
  return { type: "image", source: { type: "base64", media_type: mediaType, data } }
}

function asked(raw: unknown, calls: readonly string[], screenshots: boolean): ModelMessage | undefined {
  const message = fieldsOf(raw)
  if (message?.role !== "user" || !named(message, ["role", "content"])) return undefined
  const content = message.content
  if (calls.length === 0 && personText(content)) return { role: "user", content }
  if (
    !Array.isArray(content) ||
    content.length < Math.max(1, calls.length) ||
    content.length > calls.length + airaFileCap + 2
  ) {
    return undefined
  }
  const answers = calls.map((id, index) => toolAnswer(content[index], id, screenshots))
  if (answers.some((answer) => answer === undefined)) return undefined
  const blocks = answers.filter((answer) => answer !== undefined)
  const shown = blocks.flatMap(screenshotsOf)
  const bytes = shown.reduce((total, { source }) => total + source.data.length, 0)
  if (shown.length > airaScreenshotCap || bytes > airaScreenshotBytes) return undefined
  const rest = content.slice(calls.length)
  const trailing = fieldsOf(rest.at(-1))?.text
  const targetOnly =
    typeof trailing === "string" &&
    trailing.startsWith(airaTargetPrefix) &&
    rest.length > 1 &&
    fieldsOf(rest.at(-2))?.type !== "text"
  const more = targetOnly ? undefined : added(rest.at(-1), false)
  const beforeText = more === undefined ? rest : rest.slice(0, -1)
  const target = added(beforeText.at(-1), true)
  const sources = (target === undefined ? beforeText : beforeText.slice(0, -1)).map(sourceBlock)
  if (calls.length === 0 && sources.length === 0 && (target === undefined || more === undefined)) return undefined
  if (sources.length > airaFileCap || !sources.every((source) => source !== undefined)) return undefined
  if (sourceBytes(sources) > airaSourceBytes) return undefined
  return {
    role: "user",
    content: [...blocks, ...sources, ...(target === undefined ? [] : [target]), ...(more === undefined ? [] : [more])],
  }
}

function replied(raw: unknown): (ModelMessage & { readonly role: "assistant" }) | undefined {
  const message = fieldsOf(raw)
  if (message?.role !== "assistant" || !named(message, ["role", "content"])) return undefined
  if (!Array.isArray(message.content) || message.content.length === 0) return undefined
  const blocks = message.content.map(replyBlock)
  if (blocks.some((block) => block === undefined)) return undefined
  const content = blocks.filter((block) => block !== undefined)
  const ids = content.flatMap((block) => (block.type === "tool_use" ? [block.id] : []))
  if (new Set(ids).size !== ids.length) return undefined
  return { role: "assistant", content }
}

export function readTurn(raw: unknown): TurnRead {
  const body = fieldsOf(raw)
  if (body === undefined || !named(body, ["deck", "messages"], ["ask", "runContext"])) return { ok: false }
  const ask = body.ask
  if (ask !== undefined && !(typeof ask === "string" && askId.test(ask))) return { ok: false }
  const deck = readDeckId(body.deck)
  const list = body.messages
  if (!deck.ok || !Array.isArray(list) || list.length % 2 === 0 || list.length > airaMessageCap) return { ok: false }
  const messages: ModelMessage[] = []
  let calls: readonly string[] = []
  for (const [index, item] of list.entries()) {
    const message = index % 2 === 0 ? asked(item, calls, index === list.length - 1) : replied(item)
    if (message === undefined) return { ok: false }
    calls =
      message.role === "assistant"
        ? message.content.flatMap((block) => (block.type === "tool_use" ? [block.id] : []))
        : []
    messages.push(message)
  }
  if (body.runContext === undefined) return { ok: true, deck: deck.deck, messages, ask }
  const context = fieldsOf(body.runContext)
  if (context === undefined || !named(context, ["outline", "progress"], ["screenshot"])) return { ok: false }
  const { outline, progress } = context
  if (typeof outline !== "string" || !outline.trim() || typeof progress !== "string" || !progress.trim())
    return { ok: false }
  const screenshot = resultBlock(context.screenshot, true)
  if (screenshotsIn(messages).length + Number(screenshot !== undefined) > 1) return { ok: false }
  if (context.screenshot !== undefined && screenshot?.type !== "image") return { ok: false }
  if (screenshot?.type === "image" && screenshot.source.data.length > airaScreenshotBytes) return { ok: false }
  const runContext = { outline, progress, ...(screenshot?.type === "image" ? { screenshot } : {}) }
  return { ok: true, deck: deck.deck, messages, ask, runContext }
}

export function readReviewTurn(raw: unknown) {
  const body = fieldsOf(raw)
  if (body === undefined || !named(body, ["deck", "review"], ["ask"])) return undefined
  const ask = body.ask
  if (ask !== undefined && !(typeof ask === "string" && askId.test(ask))) return undefined
  const deck = readDeckId(body.deck)
  const review = fieldsOf(body.review)
  if (!deck.ok || review === undefined || !named(review, ["brief", "rows", "batches"])) return undefined
  const plan = readReviewPlan({ brief: review.brief, rows: review.rows })
  const batches = review.batches
  if (plan === undefined || !Array.isArray(batches) || batches.length === 0 || batches.length > airaScreenshotCap)
    return undefined
  const remaining = new Set(plan.rows.map(({ key }) => key))
  const content: ResultBlock[] = [{ type: "text", text: JSON.stringify(plan) }]
  let bytes = 0
  for (const rawBatch of batches) {
    const batch = fieldsOf(rawBatch)
    if (batch === undefined || !named(batch, ["keys", "image"])) return undefined
    const { keys } = batch
    if (!Array.isArray(keys) || keys.length === 0 || keys.length > 4) return undefined
    if (!keys.every((key) => typeof key === "string" && remaining.delete(key))) return undefined
    const image = resultBlock(batch.image, true)
    if (image?.type !== "image") return undefined
    bytes += image.source.data.length
    if (bytes > airaScreenshotBytes) return undefined
    content.push({ type: "text", text: JSON.stringify({ keys }) }, image)
  }
  return {
    deck: deck.deck,
    ask,
    messages: [{ role: "user", content } satisfies ModelInput],
    screenshots: { count: batches.length, bytes },
  }
}

function stopCall(raw: unknown): StopCall | undefined {
  const call = fieldsOf(raw)
  if (call === undefined || !named(call, ["deck", "once"])) return undefined
  const deck = readDeckId(call.deck)
  if (!deck.ok || typeof call.once !== "string" || !deckPattern.test(call.once)) return undefined
  return { deck: deck.deck, once: call.once }
}

export function readStop(raw: unknown): StopRead {
  const body = fieldsOf(raw)
  if (body === undefined || !named(body, ["ask"], ["call"]) || typeof body.ask !== "string" || !askId.test(body.ask)) {
    return { ok: false }
  }
  if (!Object.hasOwn(body, "call")) return { ok: true, ask: body.ask }
  const call = stopCall(body.call)
  return call === undefined ? { ok: false } : { ok: true, ask: body.ask, call }
}
