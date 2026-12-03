import { airaTools, type ModelMessage, type ResultBlock } from "@airdesign/catalog"
import { expect, it } from "vitest"
import { airaSystem, type ModelCall } from "./aira.js"
import { anthropicRequest } from "./anthropic-transport.js"

const first: ModelMessage = { role: "user", content: "Build the board deck." }
const call = {
  model: "claude-sonnet-5-5",
  max_tokens: 32_000,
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

it("caches a Run exchange up to its newest tool result so the next call reads it back", () => {
  const image: Extract<ResultBlock, { type: "image" }> = {
    type: "image",
    source: { type: "base64", media_type: "image/jpeg", data: "abcd" },
  }
  const runContext = { outline: "Board outline", progress: "s1 done" }
  const reply = (id: string): ModelMessage => ({
    role: "assistant",
    content: [{ type: "tool_use", id, name: "airdesign_plan", input: { check: "s1", slide: "s:256" } }],
  })
  const answer = (id: string, content: readonly ResultBlock[]): ModelMessage => ({
    role: "user",
    content: [{ type: "tool_result", tool_use_id: id, content }],
  })
  const text = { type: "text" as const, text: "Slide checked" }
  const check = anthropicRequest({ ...call, messages: [first, reply("one"), answer("one", [text, image])], runContext })
  const later = anthropicRequest({
    ...call,
    messages: [first, reply("one"), answer("one", [text, image]), reply("two"), answer("two", [text])],
    runContext: { ...runContext, progress: "s1 checked again" },
  })
  const cachedAnswer = (id: string, content: readonly ResultBlock[]) => ({
    type: "tool_result",
    tool_use_id: id,
    content,
    cache_control: { type: "ephemeral" },
  })
  expect(check.messages.at(-1)?.content).toEqual([
    cachedAnswer("one", [text, image]),
    { type: "text", text: "s1 done" },
  ])
  expect(later.messages[2]).toEqual({
    role: "user",
    content: [{ type: "tool_result", tool_use_id: "one", content: [text, image] }],
  })
  expect(later.messages.at(-1)?.content).toEqual([
    cachedAnswer("two", [text]),
    { type: "text", text: "s1 checked again" },
  ])
  expect(later.messages[0]).toEqual(check.messages[0])
})
