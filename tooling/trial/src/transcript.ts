export const voidReasons = [
  "usage-limit",
  "rate-limit",
  "overloaded",
  "login",
  "timeout",
  "api-error",
  "agent-error",
  "no-result",
] as const

export type VoidReason = (typeof voidReasons)[number]

export type Void = { readonly reason: VoidReason; readonly detail: string }

export const cutReasons = ["max-turns", "budget"] as const

export type CutReason = (typeof cutReasons)[number]

export type Counts = {
  readonly turns: number
  readonly requests: number
  readonly toolCalls: number
  readonly tools: Readonly<Record<string, number>>
  readonly toolErrors: number
  readonly denials: number
  readonly tokensIn: number
  readonly tokensOut: number
  readonly costUsd: number
}

export type Reading = {
  readonly counts: Counts
  readonly model?: string
  readonly stop?: string
  readonly void?: Void
  readonly cut?: CutReason
}

type Line = Record<string, unknown>

const lines = (transcript: string): Line[] =>
  transcript.split("\n").flatMap((line) => {
    if (line.trim() === "") return []
    try {
      const parsed: unknown = JSON.parse(line)
      return typeof parsed === "object" && parsed !== null ? [parsed as Line] : []
    } catch {
      return []
    }
  })

const blocks = (line: Line): Line[] => {
  const message = line["message"] as Line | undefined
  const content = message?.["content"]
  return Array.isArray(content) ? (content.filter((each) => typeof each === "object" && each !== null) as Line[]) : []
}

const number = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0)

const words = (value: unknown): string => (typeof value === "string" ? value : "")

const cutBy: Readonly<Record<string, CutReason>> = { error_max_turns: "max-turns", error_max_budget_usd: "budget" }

const providerSaid =
  /^(Claude AI usage limit reached|You've hit your |API Error|Invalid API key|Not logged in|OAuth token has expired|Credit balance is too low)/

const limitSaid =
  /limit reached|limit will reset|usage limit|\brate[ -]?limit(s|ed)?\b|hit your .*limit|cooling down|would exceed your .*limit|credit balance/i

const usageSaid =
  /usage_limit_reached|usage limit|limit reached|limit will reset|hit your .*limit|credit balance|resets [A-Z0-9]/i

const overloadSaid = /overload/i

const loginSaid =
  /please run \/login|log ?in|authenticat|invalid api key|invalid x-api-key|oauth token|token (has )?expired/i

const statusLine = (said: string) => said.trim() !== "" && !said.trim().includes("\n") && said.length <= 200

const reasonOf = (status: number, kind: string, failure: string | undefined, detail: string): VoidReason | undefined =>
  failure === "billing_error" || usageSaid.test(detail)
    ? "usage-limit"
    : status === 429 || kind === "rate_limit_error" || failure === "rate_limit" || limitSaid.test(detail)
      ? "rate-limit"
      : status === 529 || kind === "overloaded_error" || overloadSaid.test(detail)
        ? "overloaded"
        : status === 401 ||
            status === 403 ||
            kind === "authentication_error" ||
            failure === "authentication_failed" ||
            loginSaid.test(detail)
          ? "login"
          : status !== 0 || /^API Error/.test(detail)
            ? "api-error"
            : undefined

const classify = (result: Line, failure: string | undefined): Void | undefined => {
  const subtype = words(result["subtype"])
  if (cutBy[subtype] !== undefined) return undefined
  const status = number(result["api_error_status"])
  const kind = words(result["api_error_type"])
  const said = words(result["result"])
  const detail = [said, words(result["api_error"]), kind]
    .filter((each) => each !== "")
    .join(" · ")
    .slice(0, 300)
  const flagged =
    result["is_error"] === true ||
    status !== 0 ||
    failure !== undefined ||
    subtype.startsWith("error") ||
    result["terminal_reason"] === "api_error"
  if (flagged) {
    const reason = reasonOf(status, kind, failure, detail) ?? "agent-error"
    return {
      reason,
      detail:
        detail ||
        `the agent marked its result as an error and gave no message${failure === undefined ? "" : ` (${failure})`}`,
    }
  }
  if (providerSaid.test(said)) return { reason: reasonOf(0, kind, undefined, detail) ?? "agent-error", detail }
  if (statusLine(said) && (limitSaid.test(said) || overloadSaid.test(said)))
    return { reason: reasonOf(0, "", undefined, said) ?? "overloaded", detail }
  return undefined
}

const lastLine = (text: string) => text.trim().split("\n").at(-1)?.slice(0, 300) ?? ""

const after = (transcript: string): string => {
  const raw = transcript.split("\n")
  let at = raw.length - 1
  for (; at >= 0; at--) {
    try {
      const parsed: unknown = JSON.parse(raw[at]!)
      if (typeof parsed === "object" && parsed !== null && (parsed as Line)["type"] === "result") break
    } catch {}
  }
  return raw
    .slice(at + 1)
    .filter((line) => {
      if (line.trim() === "") return false
      try {
        const parsed: unknown = JSON.parse(line)
        if (typeof parsed !== "object" || parsed === null) return true
        const event = parsed as Line
        return event["type"] === "error" || event["error"] !== undefined || event["is_error"] === true
      } catch {
        return true
      }
    })
    .join("\n")
    .trim()
}

export const readClaudeTranscript = (transcript: string): Reading => {
  const all = lines(transcript)
  const tools: Record<string, number> = {}
  const seen = new Set<string>()
  let toolErrors = 0
  let failure: string | undefined
  const messages = new Set<string>()
  for (const line of all) {
    if (line["type"] === "assistant") {
      const id = (line["message"] as Line | undefined)?.["id"]
      if (typeof id === "string") messages.add(id)
      failure = typeof line["error"] === "string" ? line["error"] : undefined
      for (const block of blocks(line)) {
        if (block["type"] !== "tool_use" || typeof block["name"] !== "string") continue
        const use = String(block["id"] ?? `${seen.size}`)
        if (seen.has(use)) continue
        seen.add(use)
        tools[block["name"]] = (tools[block["name"]] ?? 0) + 1
      }
    }
    if (line["type"] === "user")
      for (const block of blocks(line)) if (block["type"] === "tool_result" && block["is_error"] === true) toolErrors++
  }
  const requests = messages.size
  const init = all.find((line) => line["type"] === "system" && line["subtype"] === "init")
  const result = all.findLast((line) => line["type"] === "result")
  const usage = (result?.["usage"] ?? {}) as Line
  const denied = result?.["permission_denials"]
  const counts: Counts = {
    turns: result === undefined ? requests : number(result["num_turns"]) || requests,
    requests,
    toolCalls: seen.size,
    tools,
    toolErrors,
    denials: Array.isArray(denied) ? denied.length : 0,
    tokensIn:
      number(usage["input_tokens"]) +
      number(usage["cache_read_input_tokens"]) +
      number(usage["cache_creation_input_tokens"]),
    tokensOut: number(usage["output_tokens"]),
    costUsd: number(result?.["total_cost_usd"]),
  }
  const model = typeof init?.["model"] === "string" ? init["model"] : undefined
  const stop = result === undefined ? undefined : String(result["terminal_reason"] ?? result["subtype"] ?? "")
  const trailing = result === undefined ? "" : after(transcript)
  const found: Void | undefined =
    result === undefined
      ? {
          reason: "no-result",
          detail: `the transcript has no result line${transcript.trim() === "" ? "" : `; it ends: ${lastLine(transcript)}`}`,
        }
      : trailing !== ""
        ? {
            reason: "agent-error",
            detail: `the agent command printed an error after its result: ${lastLine(trailing)}`,
          }
        : classify(result, failure)
  const cut = result === undefined ? undefined : cutBy[words(result["subtype"])]
  return {
    counts,
    ...(model === undefined ? {} : { model }),
    ...(stop === undefined || stop === "" ? {} : { stop }),
    ...(found === undefined ? {} : { void: found }),
    ...(cut === undefined ? {} : { cut }),
  }
}
