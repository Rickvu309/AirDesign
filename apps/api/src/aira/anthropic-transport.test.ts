import { airaTools, type ModelMessage, type ResultBlock } from "@airdesign/catalog"
import { expect, it } from "vitest"
import { airaSystem, type ModelCall } from "./aira.js"
import { anthropicRequest } from "./anthropic-transport.js"

const first: ModelMessage = { role: "user", content: "Build the board deck." }
const call = {
  model: "claude-sonnet-5-5",
  max_tokens: 8192,
  system: airaSystem("deckone"),
  tools: airaTools,
  messages: [first],
  metadata: { user_id: "test" },
  output_config: { effort: "low" },
} satisfies ModelCall

it("caches the fixed prefix and advances the ordinary chat breakpoint", () => {
  const request = anthropicRequest(call)
  expect(request.system).toEqual([{ type: "text", text: call.system, cache_control: { type: "ephemeral" } }])
  expect(request.cache_control).toEqual({ type: "ephemeral" })
  expect(request.messages).toEqual(call.messages)
})

it("keeps the serialized fixed prefix and opening Run outline identical while progress changes", () => {
  function request(progress: string) {
    return anthropicRequest({ ...call, runContext: { outline: "Outline: Board update", progress } })
  }
  const one = request("s1 planned")
  const two = request("s1 done")
  const keep = (value: ReturnType<typeof request>) => {
    const first = value.messages[0]?.content
    expect(first).toEqual([
      { type: "text", text: "Build the board deck." },
      { type: "text", text: "Outline: Board update", cache_control: { type: "ephemeral" } },
      expect.objectContaining({ type: "text" }),
    ])
    return JSON.stringify([value.tools, value.system, Array.isArray(first) ? first.slice(0, 2) : first])
  }
  expect(keep(one)).toBe(keep(two))
  expect(one).not.toEqual(two)
})

it("uses the same image breakpoint for a new tool result and its reuse on a later Run call", () => {
  const image: Extract<ResultBlock, { type: "image" }> = {
    type: "image",
    source: { type: "base64", media_type: "image/jpeg", data: "abcd" },
  }
  const runContext = { outline: "Board outline", progress: "s1 done" }
  function shotIn(messages: readonly ModelMessage[], carried?: typeof image) {
    return anthropicRequest({
      ...call,
      messages,
      runContext: {
        ...runContext,
        ...(carried === undefined ? {} : { screenshot: carried }),
      },
    }).messages
  }
  const reply: ModelMessage = {
    role: "assistant",
    content: [{ type: "tool_use", id: "check", name: "airdesign_plan", input: { check: "s1", slide: "s:256" } }],
  }
  const text = { type: "text" as const, text: "Slide checked" }
  const message = (content: readonly ResultBlock[]): ModelMessage => ({
    role: "user",
    content: [{ type: "tool_result", tool_use_id: "check", content }],
  })
  const check = shotIn([first, reply, message([text, image])])
  const later = shotIn([first, reply, message([text])], image)
  expect(check).toEqual(later)
  expect(check[0]?.content).toContainEqual({ ...image, cache_control: { type: "ephemeral" } })
  expect(check.at(-1)?.content).toContainEqual({ type: "tool_result", tool_use_id: "check", content: [text] })
})
