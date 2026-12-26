import { screenshotLeftOut, type ModelInput, type ModelTool } from "@airdesign/catalog"
import type { Asked } from "@airdesign/usage"
import Anthropic from "@anthropic-ai/sdk"

import type { ModelCall, ModelOpen, TokenCount, Transport } from "./aira.js"

type Block = Exclude<ModelInput["content"], string>[number]

type BlockParam = Extract<Anthropic.Beta.BetaContentBlockParam, { type: Block["type"] }>
type MessageParam = { role: ModelInput["role"]; content: string | BlockParam[] }
type StreamingRequest = Omit<Anthropic.Beta.Messages.MessageCreateParamsStreaming, "messages"> & {
  messages: MessageParam[]
}

const bindingControls = "thinking-binding-controls-2026-08-01"
const dropsEditedThinking: Anthropic.Beta.BetaThinkingConfigAdaptive = {
  type: "adaptive",
  block_binding: { prefix_mismatch_behavior: "drop_block" },
}

function blockParam(block: Block): BlockParam {
  if (block.type !== "tool_result") return block
  const { content } = block
  return { ...block, content: typeof content === "string" ? content : content.map((each) => ({ ...each })) }
}

function messageParam(message: ModelInput): MessageParam {
  if (typeof message.content === "string") return { role: message.role, content: message.content }
  return { role: message.role, content: message.content.map(blockParam) }
}

function toolParam(tool: ModelTool): Anthropic.Beta.BetaTool {
  return { name: tool.name, description: tool.description, input_schema: { ...tool.input_schema, type: "object" } }
}

const ephemeral: Anthropic.Beta.BetaCacheControlEphemeral = { type: "ephemeral" }

function cached(block: BlockParam): BlockParam {
  return block.type === "thinking" || block.type === "redacted_thinking"
    ? block
    : { ...block, cache_control: ephemeral }
}

function replyCached(messages: MessageParam[]): MessageParam[] {
  const at = messages.findLastIndex((message) => message.role === "assistant")
  const reply = messages[at]
  if (reply?.role !== "assistant" || typeof reply.content === "string") return messages
  const last = reply.content.findLastIndex((block) => block.type !== "thinking" && block.type !== "redacted_thinking")
  const block = reply.content[last]
  if (block === undefined) return messages
  return messages.with(at, { ...reply, content: reply.content.with(last, cached(block)) })
}

function runMessages(call: ModelCall, runContext: NonNullable<ModelCall["runContext"]>): MessageParam[] {
  const lastAt = call.messages.length - 1
  const messages = call.messages.map((message, index) => {
    const param = messageParam(message)
    if (param.role !== "user" || (index !== 0 && index !== lastAt)) return param
    const content: BlockParam[] =
      typeof param.content === "string" ? [{ type: "text", text: param.content }] : [...param.content]
    if (index === 0) content.push({ type: "text", text: runContext.outline, cache_control: ephemeral })
    if (index === lastAt) {
      const before = content.at(-1)
      if (index !== 0 && before !== undefined) content[content.length - 1] = cached(before)
      content.push({ type: "text", text: runContext.progress })
    }
    return { ...param, content }
  })
  return replyCached(messages)
}

export function anthropicRequest(call: ModelCall, dropsEdited = false): StreamingRequest {
  return {
    model: call.model,
    max_tokens: call.max_tokens,
    system: [{ type: "text" as const, text: call.system, cache_control: ephemeral }],
    tools: call.tools.map(toolParam),
    ...(call.runContext === undefined
      ? { messages: replyCached(call.messages.map(messageParam)), cache_control: ephemeral }
      : { messages: runMessages(call, call.runContext) }),
    metadata: { user_id: call.metadata.user_id },
    output_config: { effort: call.output_config.effort },
    ...(dropsEdited ? { thinking: dropsEditedThinking, betas: [bindingControls] } : {}),
    stream: true,
  }
}

async function* relay(stream: AsyncIterable<unknown>): AsyncIterable<unknown> {
  try {
    for await (const event of stream) yield event
  } catch (error) {
    if (!(error instanceof Anthropic.APIError)) throw error
    yield { type: "error", error: { type: error.type ?? "api_error", message: error.apiMessage ?? "" } }
  }
}

function failed(error: InstanceType<typeof Anthropic.APIError>): ModelOpen {
  return {
    ok: false,
    request: error.requestID ?? null,
    status: error.status ?? 0,
    type: error.type ?? "api_error",
    message: error.apiMessage ?? "",
  }
}

const editedHistory = "The block is bound to a different conversation"

function leavesOutScreenshot({ content }: ModelInput): boolean {
  if (typeof content === "string") return false
  return content.some(
    (block) =>
      block.type === "tool_result" &&
      typeof block.content !== "string" &&
      block.content.some((each) => each.type === "text" && each.text === screenshotLeftOut),
  )
}

function thinks({ content }: ModelInput): boolean {
  return typeof content !== "string" && content.some(({ type }) => type === "thinking" || type === "redacted_thinking")
}

function editedBeforeThinking({ messages }: ModelCall): boolean {
  const at = messages.findIndex(leavesOutScreenshot)
  return at >= 0 && messages.slice(at + 1).some(thinks)
}

async function keepingThinking<Answer>(
  call: ModelCall,
  ask: (dropsEdited: boolean) => Promise<Answer>,
): Promise<Answer> {
  const edited = editedBeforeThinking(call)
  try {
    return await ask(edited)
  } catch (error) {
    if (error instanceof Anthropic.BadRequestError && (edited || error.message.includes(editedHistory)))
      return ask(!edited)
    throw error
  }
}

function clientsFor(baseURL: string | undefined): (key: string) => Anthropic {
  const clients = new Map<string, Anthropic>()
  return (key) => {
    const client =
      clients.get(key) ?? new Anthropic({ apiKey: key, maxRetries: 0, ...(baseURL === undefined ? {} : { baseURL }) })
    clients.set(key, client)
    return client
  }
}

export function anthropicTransport(baseURL?: string): Transport {
  const clientOf = clientsFor(baseURL)
  return async (call: ModelCall, key: string, signal: AbortSignal): Promise<ModelOpen> => {
    const client = clientOf(key)
    try {
      const { data, request_id } = await keepingThinking(call, (dropsEdited) =>
        client.beta.messages.create(anthropicRequest(call, dropsEdited), { signal }).withResponse(),
      )
      return { ok: true, request: request_id ?? null, events: relay(data) }
    } catch (error) {
      if (error instanceof Anthropic.APIError) return failed(error)
      throw error
    }
  }
}

export type JsonCall = {
  readonly model: string
  readonly max_tokens: number
  readonly system: string
  readonly user: string
  readonly schema: Readonly<Record<string, unknown>>
}

export type JsonAnswer = { readonly answer: unknown; readonly usage: Asked }

export type JsonAsk = (call: JsonCall, key: string, signal: AbortSignal) => Promise<JsonAnswer>

function parsed(text: string): unknown {
  try {
    return JSON.parse(text) as unknown
  } catch {
    return undefined
  }
}

export function anthropicJson(baseURL?: string): JsonAsk {
  const clientOf = clientsFor(baseURL)
  return async (call, key, signal) => {
    const message = await clientOf(key).messages.create(
      {
        model: call.model,
        max_tokens: call.max_tokens,
        system: call.system,
        messages: [{ role: "user", content: call.user }],
        output_config: { effort: "low", format: { type: "json_schema", schema: { ...call.schema } } },
      },
      { signal },
    )
    const { usage } = message
    const asked = {
      input: usage.input_tokens,
      output: usage.output_tokens,
      write5m: usage.cache_creation_input_tokens ?? 0,
      write1h: 0,
      read: usage.cache_read_input_tokens ?? 0,
    }
    if (message.stop_reason !== "end_turn") return { answer: undefined, usage: asked }
    const text = message.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("")
    return { answer: parsed(text), usage: asked }
  }
}

const countWait = 5_000

export function anthropicCount(baseURL?: string): TokenCount {
  const clientOf = clientsFor(baseURL)
  return async (call, key, signal) =>
    keepingThinking(call, (dropsEdited) => {
      const {
        max_tokens: _maxTokens,
        metadata: _metadata,
        stream: _stream,
        ...counted
      } = anthropicRequest(call, dropsEdited)
      return clientOf(key).beta.messages.countTokens(counted, { signal, timeout: countWait })
    }).then(
      ({ input_tokens }) => input_tokens,
      () => undefined,
    )
}
