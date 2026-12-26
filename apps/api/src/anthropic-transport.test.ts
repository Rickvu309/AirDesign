import { createHash } from "node:crypto"
import { once } from "node:events"
import { createServer, type IncomingHttpHeaders } from "node:http"
import type { AddressInfo } from "node:net"

import {
  airaTools,
  fitsScreenshots,
  sentWithoutScreenshots,
  type ModelMessage,
  type ResultBlock,
} from "@airdesign/catalog"
import { afterAll, beforeAll, expect, it, vi } from "vitest"

import { airaMaxTokens, airaModel, type ModelCall } from "./aira/aira.js"
import { airaSystems } from "./aira/aira-systems.js"
import { failureOf, fixtureText, streamEvents } from "./testing/aira-replay.js"
import { anthropicCount, anthropicRequest, anthropicTransport } from "./aira/anthropic-transport.js"

const fakeKey = "test-key-not-real"
const call: ModelCall = {
  model: airaModel,
  max_tokens: airaMaxTokens,
  system: airaSystems.deck,
  tools: airaTools,
  messages: [
    { role: "user", content: "How should slide two open?" },
    {
      role: "assistant",
      content: [
        { type: "thinking", thinking: "", signature: "EqQBCgIYAhIMfixturesignature" },
        { type: "redacted_thinking", data: "EmwKAhgBEgyfixtureredacted" },
        { type: "text", text: "I will read the deck first." },
        {
          type: "tool_use",
          id: "toolu_fixture_read",
          name: "airdesign_execute",
          input: { deck: "airadeck", script: "get()" },
        },
      ],
    },
    {
      role: "user",
      content: [
        { type: "tool_result", tool_use_id: "toolu_fixture_read", content: "stale", is_error: true },
        { type: "text", text: "Keep it short." },
      ],
    },
  ],
  metadata: { user_id: "0f".repeat(32) },
  output_config: { effort: "low" },
}

type SentBody = { system?: unknown; tools?: unknown; messages: readonly { role: string; content: unknown }[] }

function prefixOf(body: unknown, count: number): string {
  const { system, tools, messages } = body as SentBody
  const before = messages.slice(0, count).map(({ role, content }) => ({
    role,
    content: typeof content === "string" ? [{ type: "text", text: content }] : content,
  }))
  const compared = JSON.stringify([system, tools, before], (key, value: unknown) =>
    key === "cache_control" || key === "signature" ? undefined : value,
  )
  return createHash("sha256").update(compared).digest("hex")
}

function editedThinking(body: unknown): number {
  return (body as SentBody).messages.reduce((total, { content }, at) => {
    const blocks = Array.isArray(content) ? (content as { type: string; signature?: string }[]) : []
    const edited = blocks.filter((block) => block.type === "thinking" && block.signature !== prefixOf(body, at))
    return total + edited.length
  }, 0)
}

const held = "held"
const openChat = "open-chat"
const oldModel = "a model without adaptive thinking"
const bindingControls = "thinking-binding-controls-2026-08-01"

function dropsEditedThinking(headers: IncomingHttpHeaders, body: unknown): boolean {
  const { thinking } = body as { thinking?: { block_binding?: { prefix_mismatch_behavior?: string } } }
  return (
    String(headers["anthropic-beta"]).split(",").includes(bindingControls) &&
    thinking?.block_binding?.prefix_mismatch_behavior === "drop_block"
  )
}

function sentBody(request: ReturnType<typeof anthropicRequest>): unknown {
  const { betas: _, ...body } = request
  return JSON.parse(JSON.stringify(body)) as unknown
}

let fixture = "turn.sse"
let upstreamClosed = "open"
const seen: { headers: IncomingHttpHeaders; body: unknown }[] = []
const server = createServer((req, res) => {
  const chunks: Buffer[] = []
  req.on("data", (chunk: Buffer) => chunks.push(chunk))
  req.on("end", () => {
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown
    seen.push({ headers: req.headers, body })
    const rejected = fixture === openChat && editedThinking(body) > 0 && !dropsEditedThinking(req.headers, body)
    const unknown = fixture === oldModel && (body as { thinking?: unknown }).thinking !== undefined
    const refusal = rejected || unknown ? "edited-history.json" : fixture
    if (refusal.endsWith(".json")) {
      const failure = failureOf(refusal)
      res.writeHead(failure.status, { "content-type": "application/json", "request-id": "req_fixture_sdk" })
      res.end(JSON.stringify(failure.body))
      return
    }
    if (req.url?.includes("/count_tokens") === true) {
      res.writeHead(200, { "content-type": "application/json", "request-id": "req_fixture_sdk" })
      res.end(JSON.stringify({ input_tokens: 4_321 }))
      return
    }
    res.writeHead(200, { "content-type": "text/event-stream", "request-id": "req_fixture_sdk" })
    if (fixture !== held) {
      res.end(fixtureText(fixture === openChat || fixture === oldModel ? "turn.sse" : fixture))
      return
    }
    res.on("close", () => {
      upstreamClosed = res.writableEnded ? "ended" : "closed"
    })
    res.write(fixtureText("turn.sse").split("\n\n").slice(0, 4).join("\n\n") + "\n\n")
  })
})
let base = ""

beforeAll(async () => {
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`
})

afterAll(async () => {
  server.close()
  await once(server, "close")
})

async function opened(name: string) {
  fixture = name
  const open = await anthropicTransport(base)(call, fakeKey, new AbortController().signal)
  if (!open.ok) return { open, events: [] }
  const events: unknown[] = []
  for await (const event of open.events) events.push(event)
  return { open, events }
}

it("streams a recorded tool turn through the SDK event by event", async () => {
  const { events } = await opened("tool.sse")
  expect(events).toEqual(streamEvents("tool.sse").filter((event) => (event as { type?: string }).type !== "ping"))
})

it("streams a recorded turn through the SDK with the request id, the pinned call and the given key", async () => {
  const { open, events } = await opened("turn.sse")
  expect(open).toMatchObject({ ok: true, request: "req_fixture_sdk" })
  expect(events).toEqual(streamEvents("turn.sse").filter((event) => (event as { type?: string }).type !== "ping"))
  const last = seen.at(-1)
  expect(last?.headers.authorization).toBe(`Bearer ${fakeKey}`)
  const [question, reply, answer] = call.messages
  const replyBlocks = reply?.role === "assistant" ? reply.content : []
  expect(last?.body).toEqual({
    ...call,
    messages: [
      question,
      {
        role: "assistant",
        content: [...replyBlocks.slice(0, -1), { ...replyBlocks.at(-1), cache_control: { type: "ephemeral" } }],
      },
      answer,
    ],
    system: [{ type: "text", text: call.system, cache_control: { type: "ephemeral" } }],
    cache_control: { type: "ephemeral" },
    stream: true,
  })
})

const picture: ResultBlock = {
  type: "image",
  source: { type: "base64", media_type: "image/jpeg", data: "abcd" },
}
const plan = { outline: "Slide outline: s1 Churn fell", progress: "s1 checking" }
const opening: ModelMessage = { role: "user", content: "Check slide one." }
const looked = (content: string | readonly ResultBlock[]): ModelMessage => ({
  role: "user",
  content: [{ type: "tool_result", tool_use_id: "toolu_look", content }],
})

function chatAfter(before: ModelCall): ModelCall {
  const thinking = (sent: readonly ModelMessage[]) => ({
    type: "thinking" as const,
    thinking: "",
    signature: prefixOf(anthropicRequest({ ...before, messages: sent }), sent.length),
  })
  const shown = [
    opening,
    {
      role: "assistant" as const,
      content: [
        thinking([opening]),
        { type: "tool_use" as const, id: "toolu_look", name: "airdesign_execute", input: { script: "screenshot()" } },
      ],
    },
    looked([{ type: "text", text: "Slide 1" }, picture]),
  ]
  return {
    ...before,
    messages: [
      ...shown,
      { role: "assistant", content: [thinking(shown), { type: "text", text: "The title overlaps the chart." }] },
      { role: "user", content: "Fix it." },
    ],
  }
}

const releasedGuide = (name: string) => airaSystems.deck.replace(`<guide name="${name}">`, "$&\nOne more rule.")
const swapped = (chat: ModelCall, answer: ModelMessage): ModelCall => ({
  ...chat,
  messages: chat.messages.map((message, at) => (at === 2 ? answer : message)),
})

const withoutThinking = (message: ModelMessage): ModelMessage =>
  message.role === "user" ? message : { ...message, content: message.content.filter(({ type }) => type !== "thinking") }

const seenLeftOut = "a seen screenshot was swapped for words"
const changes: readonly [string, number, ModelCall["runContext"], (chat: ModelCall) => ModelCall][] = [
  ["nothing before it changed", 0, undefined, (chat) => chat],
  ["a release edited the look guide", 2, undefined, (chat) => ({ ...chat, system: releasedGuide("look") })],
  ["a release edited the air-mode guide", 2, undefined, (chat) => ({ ...chat, system: releasedGuide("air-mode") })],
  [
    "a release reworded a tool",
    2,
    undefined,
    (chat) => ({ ...chat, tools: chat.tools.map((tool) => ({ ...tool, description: `${tool.description} Now.` })) }),
  ],
  [
    seenLeftOut,
    1,
    undefined,
    (chat) => ({
      ...chat,
      messages: chat.messages.slice(0, -1).map(sentWithoutScreenshots).concat(chat.messages.slice(-1)),
    }),
  ],
  [
    "a seen screenshot was swapped for words and the model never thought",
    0,
    undefined,
    (chat) => ({ ...chat, messages: chat.messages.map(sentWithoutScreenshots).map(withoutThinking) }),
  ],
  ["a large result was trimmed", 1, undefined, (chat) => swapped(chat, looked("This result was too large."))],
  ["a plan began mid-chat", 2, undefined, (chat) => ({ ...chat, runContext: plan })],
  ["the plan's progress moved on", 2, plan, (chat) => ({ ...chat, runContext: { ...plan, progress: "s1 done" } })],
  ["the plan was revised", 2, plan, (chat) => ({ ...chat, runContext: { ...plan, outline: "Slide outline: s1 New" } })],
]

it.each(changes)("answers and counts an open chat when %s", async (name, edited, runContext, change) => {
  const { runContext: _none, ...fresh } = call
  const chat = change(chatAfter({ ...fresh, ...(runContext === undefined ? {} : { runContext }) }))
  fixture = openChat
  const before = seen.length
  const open = await anthropicTransport(base)(chat, fakeKey, new AbortController().signal)
  const sent = seen.slice(before)
  expect(open).toMatchObject({ ok: true })
  expect(editedThinking(sent.at(-1)?.body)).toBe(edited)
  expect(sent.map(({ headers, body }) => dropsEditedThinking(headers, body))).toEqual(
    name === seenLeftOut ? [true] : edited > 0 ? [false, true] : [false],
  )
  expect(sent.at(-1)?.body).toEqual(sentBody(anthropicRequest(chat, edited > 0)))
  expect(await anthropicCount(base)(chat, fakeKey, new AbortController().signal)).toBe(4_321)
})

it("answers a chat whose older screenshots left on a model that refuses the thinking setting", async () => {
  const chat = chatAfter(call)
  const left = { ...chat, messages: [...chat.messages.slice(0, -1).map(sentWithoutScreenshots), chat.messages.at(-1)!] }
  fixture = oldModel
  const before = seen.length
  expect(await anthropicTransport(base)(left, fakeKey, new AbortController().signal)).toMatchObject({ ok: true })
  expect(seen.slice(before).map(({ headers, body }) => dropsEditedThinking(headers, body))).toEqual([true, false])
})

const stepsAsked = 60

async function longChat(reopenedAt?: number): Promise<{ requests: number[]; edited: number }> {
  fixture = openChat
  const short = { ...call, system: "Design slides.", tools: [] }
  let messages: readonly ModelMessage[] = [opening]
  const requests: number[] = []
  for (let step = 0; step < stepsAsked; step += 1) {
    const chat = { ...short, messages }
    const { signal } = new AbortController()
    const before = seen.length
    expect(await anthropicCount(base)(chat, fakeKey, signal)).toBe(4_321)
    expect(await anthropicTransport(base)(chat, fakeKey, signal)).toMatchObject({ ok: true })
    requests.push(seen.length - before)
    const signature = prefixOf(anthropicRequest(chat), messages.length)
    const reply: ModelMessage = {
      role: "assistant",
      content: [
        { type: "thinking", thinking: "", signature },
        { type: "tool_use", id: "toolu_look", name: "airdesign_execute", input: { script: "screenshot()" } },
      ],
    }
    const next = looked([{ type: "text", text: `Look ${step}` }, picture])
    const history = [...messages, reply]
    const fits = step !== reopenedAt && fitsScreenshots([...history, next])
    messages = [...(fits ? history : history.map(sentWithoutScreenshots)), next]
  }
  return { requests, edited: editedThinking(seen.at(-1)?.body) }
}

it.each([
  ["kept open", undefined],
  ["reopened early", 5],
])("has no step refused in a long chat %s after its older screenshots left", async (_, reopenedAt) => {
  const { requests, edited } = await longChat(reopenedAt)
  expect(edited).toBeGreaterThan(0)
  expect(requests).toEqual(requests.map(() => 2))
})

it("answers 429, 529 and a usage-limit 400 as failures with their type, status and request id", async () => {
  expect((await opened("rate-limit.json")).open).toEqual({
    ok: false,
    request: "req_fixture_sdk",
    status: 429,
    type: "rate_limit_error",
    message: failureOf("rate-limit.json").body.error.message,
  })
  expect((await opened("overloaded.json")).open).toMatchObject({ ok: false, status: 529, type: "overloaded_error" })
  expect((await opened("usage-limit.json")).open).toMatchObject({
    ok: false,
    status: 400,
    type: "invalid_request_error",
  })
})

it("relays an error event in the stream as an error event", async () => {
  const { open, events } = await opened("overloaded.sse")
  expect(open.ok).toBe(true)
  expect(events).toEqual([{ type: "error", error: { type: "overloaded_error", message: "Overloaded" } }])
})

it("closes the model's HTTP request when the signal aborts mid-stream and ends the events without an error", async () => {
  fixture = held
  const stopping = new AbortController()
  const open = await anthropicTransport(base)(call, fakeKey, stopping.signal)
  if (!open.ok) throw new Error("open")
  const events: unknown[] = []
  for await (const event of open.events) {
    events.push(event)
    if ((event as { type?: string }).type === "content_block_delta") stopping.abort()
  }
  expect(events.map((event) => (event as { type?: string }).type)).toEqual([
    "message_start",
    "content_block_start",
    "content_block_delta",
  ])
  await vi.waitFor(() => {
    expect(upstreamClosed).toBe("closed")
  })
})

it("counts the body a model call sends, less the fields only a model call takes, and counts nothing when the count fails", async () => {
  await opened("turn.sse")
  const sent = seen.at(-1)?.body as Record<string, unknown>
  const count = anthropicCount(base)
  expect(await count(call, fakeKey, new AbortController().signal)).toBe(4_321)
  const callOnly = new Set(["max_tokens", "metadata", "stream"])
  expect(seen.at(-1)?.body).toEqual(Object.fromEntries(Object.entries(sent).filter(([name]) => !callOnly.has(name))))
  fixture = "overloaded.json"
  expect(await count(call, fakeKey, new AbortController().signal)).toBeUndefined()
})
