import { describe, expect, it } from "vitest"
import { readClaudeTranscript, type VoidReason } from "./transcript.ts"

const lines = (...each: unknown[]) => each.map((line) => JSON.stringify(line)).join("\n")

const limited = (status: number, result: string) => ({
  type: "result",
  subtype: "success",
  is_error: true,
  num_turns: 1,
  api_error_status: status,
  terminal_reason: "api_error",
  result,
  usage: { input_tokens: 0, output_tokens: 0 },
})

const recorded: readonly (readonly [string, Record<string, unknown>, VoidReason])[] = [
  [
    "5-hour limit (agent-journey limit-runs, 11 runs)",
    { ...limited(429, "You've hit your 5-hour limit · resets 4:50pm (UTC)"), api_error_type: "rate_limit_error" },
    "usage-limit",
  ],
  [
    "credentials cooling down, sonnet (design-house void/c11-429, 10 runs)",
    {
      ...limited(
        429,
        "API Error: Request rejected (429) · All credentials for model claude-sonnet-5-5 are cooling down (last error: rate_limit_error: This request would exceed your account's rate limit. Please try again later.) (reset after 10m14s)",
      ),
      api_error_type: "rate_limit_error",
    },
    "rate-limit",
  ],
  [
    "account rate limit (design-house void/c11-429)",
    limited(
      429,
      "API Error: Request rejected (429) · This request would exceed your account's rate limit. Please try again later. (reset after 11m22s)",
    ),
    "rate-limit",
  ],
  [
    "older usage-limit message with no error flag",
    {
      type: "result",
      subtype: "success",
      is_error: false,
      num_turns: 1,
      result: "Claude AI usage limit reached|1765000000",
    },
    "usage-limit",
  ],
  [
    "limit text with no status",
    { type: "result", subtype: "success", is_error: true, num_turns: 1, result: "You've hit your limit · resets 3pm" },
    "usage-limit",
  ],
  [
    "credit balance",
    { type: "result", subtype: "success", is_error: true, num_turns: 1, result: "Credit balance is too low" },
    "usage-limit",
  ],
  [
    "weekly limit from a gateway sign-in (trial out/noise-three-slides-3, 2026-12-08)",
    {
      ...limited(429, "You've hit your weekly limit · resets Dec 10, 9pm (UTC)"),
      api_error_type: "rate_limit_error",
      api_error: "usage_limit_reached",
    },
    "usage-limit",
  ],
  ["overload with status", limited(529, "API Error: 529 Overloaded"), "overloaded"],
  [
    "overload text only",
    { type: "result", subtype: "success", is_error: true, num_turns: 1, result: "API Error: Overloaded" },
    "overloaded",
  ],
  [
    "invalid key",
    { type: "result", subtype: "success", is_error: true, num_turns: 1, result: "Invalid API key · Please run /login" },
    "login",
  ],
  [
    "not logged in",
    { type: "result", subtype: "success", is_error: true, num_turns: 1, result: "Not logged in · Please run /login" },
    "login",
  ],
  [
    "expired OAuth token",
    {
      ...limited(401, "OAuth token has expired. Please obtain a new token or refresh your existing token."),
      api_error_type: "authentication_error",
    },
    "login",
  ],
  ["server error", limited(500, "API Error: 500 Internal server error"), "api-error"],
  [
    "5-hour limit with an error flag",
    { type: "result", subtype: "success", is_error: true, num_turns: 1, result: "5-hour limit reached ∙ resets 3pm" },
    "usage-limit",
  ],
  [
    "weekly limit with an error flag",
    { type: "result", subtype: "success", is_error: true, num_turns: 1, result: "Weekly limit reached" },
    "usage-limit",
  ],
  [
    "Opus weekly limit with an error flag",
    { type: "result", subtype: "success", is_error: true, num_turns: 1, result: "Opus weekly limit reached" },
    "usage-limit",
  ],
  [
    "a generic error the agent flags",
    { type: "result", subtype: "success", is_error: true, num_turns: 1, result: "Something went wrong" },
    "agent-error",
  ],
  [
    "a flagged error with no words",
    { type: "result", subtype: "success", is_error: true, num_turns: 1 },
    "agent-error",
  ],
  ["an error subtype with no flag", { type: "result", subtype: "error_during_execution", num_turns: 1 }, "agent-error"],
  [
    "a usage limit with no error flag that names its reset",
    {
      type: "result",
      subtype: "success",
      is_error: false,
      num_turns: 1,
      result: "Claude usage limit reached. Your limit will reset at 3pm",
    },
    "usage-limit",
  ],
  [
    "an overload with no error flag",
    { type: "result", subtype: "success", is_error: false, num_turns: 1, result: "Overloaded, try again later" },
    "overloaded",
  ],
]

describe("reading a Claude Code stream-json transcript", () => {
  it.each(recorded)("voids %s", (_, result, reason) => {
    expect(readClaudeTranscript(lines({ type: "system", subtype: "init", model: "m" }, result)).void?.reason).toBe(
      reason,
    )
  })

  it("voids a rate limit the last assistant message names when the result does not", () => {
    const said = {
      type: "assistant",
      error: "rate_limit",
      message: { id: "m2", content: [{ type: "text", text: "You've hit your 5-hour limit" }] },
    }
    const read = readClaudeTranscript(
      lines(said, { type: "result", subtype: "success", is_error: false, num_turns: 2, result: "" }),
    )
    expect(read.void?.reason).toBe("rate-limit")
  })

  it("voids a rate limit that cut a run short after real work, and keeps the work counted", () => {
    const work = {
      type: "assistant",
      message: { id: "m1", content: [{ type: "tool_use", id: "t1", name: "Bash", input: {} }] },
    }
    const read = readClaudeTranscript(
      lines(work, limited(429, "API Error: Request rejected (429) · All credentials for model are cooling down")),
    )
    expect(read.void?.reason).toBe("rate-limit")
    expect(read.counts.toolCalls).toBe(1)
  })

  it("keeps a finished answer that only mentions limits or login as a result", () => {
    const answer = {
      type: "result",
      subtype: "success",
      is_error: false,
      num_turns: 3,
      result: "I added rate limiting and a login page.",
    }
    expect(readClaudeTranscript(lines(answer)).void).toBeUndefined()
    expect(readClaudeTranscript('{"type":"system","subtype":"init"}\nnot json').void?.reason).toBe("no-result")
  })

  it("records why it voids a run the agent flags as an error", () => {
    const read = readClaudeTranscript(
      lines({ type: "result", subtype: "success", is_error: true, num_turns: 1, result: "Something went wrong" }),
    )
    expect(read.void).toEqual({ reason: "agent-error", detail: "Something went wrong" })
    expect(readClaudeTranscript(lines({ type: "result", subtype: "success", is_error: true })).void?.detail).toBe(
      "the agent marked its result as an error and gave no message",
    )
  })

  it("voids a run whose transcript ends in the agent command's own error, after a clean result", () => {
    const clean = { type: "result", subtype: "success", is_error: false, num_turns: 2, result: "Done." }
    const text = `${lines(clean)}\nError: Cannot read properties of undefined (reading 'flush')`
    expect(readClaudeTranscript(text).void).toEqual({
      reason: "agent-error",
      detail:
        "the agent command printed an error after its result: Error: Cannot read properties of undefined (reading 'flush')",
    })
    expect(readClaudeTranscript(lines(clean, { type: "error", message: "stream closed" })).void?.reason).toBe(
      "agent-error",
    )
    expect(readClaudeTranscript(lines(clean, { type: "system", subtype: "status" })).void).toBeUndefined()
    expect(readClaudeTranscript(`${lines({ type: "system", subtype: "init" })}\nError: spawn ENOENT`).void).toEqual({
      reason: "no-result",
      detail: "the transcript has no result line; it ends: Error: spawn ENOENT",
    })
  })

  it("keeps a run about rate limits: limit words while working or in a long final answer do not void it", () => {
    const work = (text: string) => ({ type: "assistant", message: { id: "m1", content: [{ type: "text", text }] } })
    const tool = {
      type: "user",
      message: {
        content: [
          {
            type: "tool_result",
            tool_use_id: "t1",
            content: "Rate limit reached · usage limit will reset at 3pm · overloaded",
          },
        ],
      },
    }
    const answer = {
      type: "result",
      subtype: "success",
      is_error: false,
      num_turns: 4,
      result:
        "Done. The login route now answers 429 once the rate limit is reached.\n\nTests cover the usage limit and the overloaded case.",
    }
    expect(
      readClaudeTranscript(lines(work("The usage limit reached message must reset at 3pm."), tool, answer)).void,
    ).toBeUndefined()
  })

  it("marks a run stopped by its turn or budget limit as cut off", () => {
    const turns = readClaudeTranscript(
      lines({ type: "result", subtype: "error_max_turns", is_error: true, num_turns: 9, usage: {} }),
    )
    expect(turns).toMatchObject({ cut: "max-turns", stop: "error_max_turns" })
    expect(turns.void).toBeUndefined()
    const budget = readClaudeTranscript(
      lines({ type: "result", subtype: "error_max_budget_usd", is_error: true, num_turns: 9, usage: {} }),
    )
    expect(budget).toMatchObject({ cut: "budget" })
    expect(budget.void).toBeUndefined()
  })

  it("counts tools once per call, tool errors, permission denials and every input token", () => {
    const use = (id: string, name: string) => ({ type: "tool_use", id, name, input: {} })
    const read = readClaudeTranscript(
      lines(
        { type: "assistant", message: { id: "m1", content: [{ type: "text", text: "hi" }] } },
        { type: "assistant", message: { id: "m1", content: [use("t1", "Read")] } },
        { type: "assistant", message: { id: "m1", content: [use("t1", "Read")] } },
        { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "t1", is_error: true }] } },
        { type: "assistant", message: { id: "m2", content: [use("t2", "Edit"), use("t3", "Read")] } },
        {
          type: "result",
          is_error: false,
          num_turns: 3,
          total_cost_usd: 0.01,
          permission_denials: [{ tool_name: "Bash" }],
          usage: { input_tokens: 5, cache_read_input_tokens: 100, cache_creation_input_tokens: 20, output_tokens: 7 },
        },
      ),
    )
    expect(read.counts).toEqual({
      turns: 3,
      requests: 2,
      toolCalls: 3,
      tools: { Read: 2, Edit: 1 },
      toolErrors: 1,
      denials: 1,
      tokensIn: 125,
      tokensOut: 7,
      costUsd: 0.01,
    })
  })
})
