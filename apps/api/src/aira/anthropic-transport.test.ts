import { airaTools, sentWithoutScreenshots, type ModelMessage, type ResultBlock } from "@airdesign/catalog"
import { expect, it } from "vitest"
import { type ModelCall } from "./aira.js"
import { airaSystems } from "./aira-systems.js"
import { anthropicRequest } from "./anthropic-transport.js"

const first: ModelMessage = { role: "user", content: "Build the board deck." }
const call = {
  model: "claude-sonnet-5-5",
  max_tokens: 32_000,
  system: airaSystems.deck,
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

type Request = ReturnType<typeof anthropicRequest>

function unmarked(value: unknown): string {
  return JSON.stringify(value, (key, each: unknown) => (key === "cache_control" ? undefined : each))
}

function entriesOf(request: Request) {
  return request.messages.flatMap((message) =>
    (typeof message.content === "string" ? [{ type: "text" as const, text: message.content }] : message.content).map(
      (block) => ({ role: message.role, block }),
    ),
  )
}

function markedAt(request: Request): number[] {
  const entries = entriesOf(request)
  return entries.flatMap(({ block }, at) =>
    "cache_control" in block || (request.cache_control !== undefined && at === entries.length - 1) ? [at] : [],
  )
}

function prefixAt(request: Request, at: number): string {
  return unmarked([[request.tools, request.system], entriesOf(request).slice(0, at + 1)])
}

function written(request: Request): string[] {
  return [prefixAt(request, -1), ...markedAt(request).map((at) => prefixAt(request, at))]
}

function readable(request: Request): string[] {
  const lookback = 20
  return [
    prefixAt(request, -1),
    ...markedAt(request).flatMap((at) =>
      Array.from({ length: Math.min(lookback, at + 1) }, (_, back) => prefixAt(request, at - back)),
    ),
  ]
}

function through(request: Request, count: number): string {
  const blocks = request.messages
    .slice(0, count)
    .reduce((total, message) => total + (typeof message.content === "string" ? 1 : message.content.length), 0)
  return unmarked([[request.tools, request.system], entriesOf(request).slice(0, blocks)])
}

it.each([
  ["an ordinary chat", undefined],
  ["a Run", { outline: "Board outline", progress: "s1 done" }],
])("keeps the history before a screenshot cached for the next call in %s", (_, runContext) => {
  const image: Extract<ResultBlock, { type: "image" }> = {
    type: "image",
    source: { type: "base64", media_type: "image/jpeg", data: "abcd" },
  }
  const reply = (id: string): ModelMessage => ({
    role: "assistant",
    content: [
      { type: "thinking", thinking: "", signature: `signed ${id}` },
      { type: "tool_use", id, name: "airdesign_screenshot", input: { slide: "s:256" } },
    ],
  })
  const answer = (id: string, content: readonly ResultBlock[]): ModelMessage => ({
    role: "user",
    content: [{ type: "tool_result", tool_use_id: id, content }],
  })
  const text = { type: "text" as const, text: "Slide drawn" }
  const sent = [first, reply("one"), answer("one", [text]), reply("two"), answer("two", [text, image])]
  const shot = anthropicRequest({ ...call, messages: sent, ...(runContext === undefined ? {} : { runContext }) })
  const next = anthropicRequest({
    ...call,
    messages: [...sent.map(sentWithoutScreenshots), reply("three"), answer("three", [text])],
    ...(runContext === undefined ? {} : { runContext: { ...runContext, progress: "s1 checked" } }),
  })
  const cachedByShot = new Set(written(shot))
  const read = readable(next).filter((prefix) => cachedByShot.has(prefix))
  expect(read).toContain(through(next, 4))
  expect(through(next, 4)).toBe(through(shot, 4))
  expect(through(next, 5)).not.toBe(through(shot, 5))
})
