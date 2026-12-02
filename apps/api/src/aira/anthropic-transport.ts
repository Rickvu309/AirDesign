import { screenshotsIn, type ModelInput, type ModelTool } from "@airdesign/catalog"
import Anthropic from "@anthropic-ai/sdk"

import type { ModelCall, ModelOpen, Transport } from "./aira.js"

type Block = Exclude<ModelInput["content"], string>[number]

function blockParam(block: Block): Anthropic.ContentBlockParam {
  if (block.type !== "tool_result") return block
  const { content } = block
  return { ...block, content: typeof content === "string" ? content : content.map((each) => ({ ...each })) }
}

function messageParam(message: ModelInput): Anthropic.MessageParam {
  if (typeof message.content === "string") return { role: message.role, content: message.content }
  return { role: message.role, content: message.content.map(blockParam) }
}

function toolParam(tool: ModelTool): Anthropic.Tool {
  return { name: tool.name, description: tool.description, input_schema: { ...tool.input_schema, type: "object" } }
}

const ephemeral: Anthropic.CacheControlEphemeral = { type: "ephemeral" }

function runMessages(call: ModelCall, runContext: NonNullable<ModelCall["runContext"]>): Anthropic.MessageParam[] {
  const screenshot = screenshotsIn(call.messages)[0] ?? runContext.screenshot
  return call.messages.map((message, index) => {
    const param = messageParam(message)
    const first = index === 0
    const last = index === call.messages.length - 1
    if (param.role !== "user" || (!first && !last)) return param
    const content: Anthropic.ContentBlockParam[] =
      typeof param.content === "string" ? [{ type: "text", text: param.content }] : param.content
    if (first) {
      content.push({ type: "text", text: runContext.outline, cache_control: ephemeral })
      if (screenshot !== undefined) {
        content.push(
          { type: "text", text: "Most recent slide screenshot, which may predate later edits." },
          { ...screenshot, cache_control: ephemeral },
        )
      }
    }
    if (last) {
      for (const [at, block] of content.entries()) {
        if (block.type === "tool_result" && Array.isArray(block.content)) {
          const remaining = block.content.filter((part) => part.type !== "image")
          content[at] = { ...block, content: remaining.length === 0 ? "" : remaining }
        }
      }
      content.push({ type: "text", text: runContext.progress })
    }
    return { ...param, content }
  })
}

export function anthropicRequest(call: ModelCall): Anthropic.MessageCreateParamsStreaming {
  return {
    model: call.model,
    max_tokens: call.max_tokens,
    ...(call.tools.length === 0
      ? { system: call.system, messages: call.messages.map(messageParam) }
      : {
          system: [{ type: "text" as const, text: call.system, cache_control: ephemeral }],
          tools: call.tools.map(toolParam),
          ...(call.runContext === undefined
            ? { messages: call.messages.map(messageParam), cache_control: ephemeral }
            : { messages: runMessages(call, call.runContext) }),
        }),
    metadata: { user_id: call.metadata.user_id },
    output_config: { effort: call.output_config.effort },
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

export function anthropicTransport(baseURL?: string): Transport {
  const clients = new Map<string, Anthropic>()
  return async (call: ModelCall, key: string, signal: AbortSignal): Promise<ModelOpen> => {
    const client =
      clients.get(key) ?? new Anthropic({ apiKey: key, maxRetries: 0, ...(baseURL === undefined ? {} : { baseURL }) })
    clients.set(key, client)
    try {
      const { data, request_id } = await client.messages.create(anthropicRequest(call), { signal }).withResponse()
      return { ok: true, request: request_id ?? null, events: relay(data) }
    } catch (error) {
      if (error instanceof Anthropic.APIError) return failed(error)
      throw error
    }
  }
}
