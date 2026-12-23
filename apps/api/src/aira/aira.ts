import {
  airaBodyCap,
  airaInputBytes,
  airaWordBytes,
  airaChatScreenshotBytes,
  airaChatScreenshotCap,
  airaAskTool,
  airaPlanTool,
  airaTools,
  screenshotTokenCeiling,
  screenshotsIn,
  readDeckId,
  readTurn,
  type AiraRunContext,
  type ModelInput,
  type ModelMessage,
  type ModelTool,
  type ReplyBlock,
} from "@airdesign/catalog"
import { bytesOf } from "@airdesign/doom"
import { carriedInstructions, forAdmin } from "@airdesign/agent"
import { allowance, usage } from "@airdesign/usage"
import { airaOffered, capOf, hostedLimits, type AiraLimits } from "./aira-limits.js"
import { ceilingRefusal, sharedSpend } from "./shared-spend.js"
import {
  readLedger,
  writeLedger,
  applied,
  turnOver,
  weekUsage,
  type Stored,
  type WeekUsage,
} from "../usage/aira-ledger.js"
import { autoResetCredits } from "../usage/credits.js"

import type { JsonAsk } from "./anthropic-transport.js"
import type { Closing, Followed } from "./aira-closing.js"
import { admit } from "../account/admit.js"
import { lockedLog, writeLog } from "../account/caller-log.js"
import { overloaded, play, type AiraEvent, type Counts, type Played, type Reported } from "./aira-stream.js"
import { type Sql, withLock } from "../platform/pool.js"
import { accountId, type Signal, type Track } from "../signals/signals.js"

export const airaModel = "claude-sonnet-5-6"
export const airaEfforts = ["low", "medium", "high", "xhigh", "max"] as const
type AiraEffort = (typeof airaEfforts)[number]
export const airaEffort: AiraEffort = "medium"
export const airaMaxTokens = 32_000
export const airaTurnCap = airaBodyCap + airaChatScreenshotBytes + airaChatScreenshotCap * 128
export const staleTurn = 900_000

const framing = 64
const nanosPerCent = 10_000_000

const airaRole =
  'You are Aira, the AI agent inside AirDesign. The person watches the deck change as you edit it. Answer plainly and briefly. Say when a fact should be checked. For long tasks, work in batches and check the current deck before repeating an edit. The deck records the work already done, even if older tool results are omitted. Give each execute call a summary, the few words the person sees for that step, such as "Add the pricing slide".'

const airaPlanning = `Work like a senior designer who ships. For a new deck or several slides, settle the look once before building: read the deck and its style, then choose the type, colour and layout system every slide shares. Build in batches, several slides in one execute call when they share a pattern. Then screenshot every slide you changed and judge each one yourself at full size: fix overflow, overlaps, crowding, weak hierarchy, unclear titles and anything a careful designer would not send, and look again after each fix. Finish only when every changed slide is one you would hand over. ${airaPlanTool.name} is optional: for long builds it shows the person a slide outline. Once you have a plan, look at each row's slide through the plan's check, which returns its measured problems and screenshot and marks the row done when it passes, and screenshot any other changed slide. Quick requests skip the plan. Keep the person informed in a sentence or two between batches.`

const airaConversation = `A message may include a "Selected edit target (stable IDs)" block for the instruction that follows. Edit only those slide IDs, or only the listed layer IDs when present, unless the person explicitly asks for a wider scope. Use the IDs even if slides have moved. If a target is gone, say so and leave other slides and layers alone. A later instruction can supply its own target.
Use ${airaAskTool.name} by itself, at most once per request, only when the answer would materially change the work and you cannot infer it from the brief or deck. Ask one question with two to four short options. If the person delegates the decision or no question is needed, use your judgment.`

export const airaSystem = `${airaRole}\n\n${airaPlanning}\n\n${airaConversation}\n\n${carriedInstructions()}`

export function airaMessages(deck: string, messages: readonly ModelMessage[]): readonly ModelMessage[] {
  const [first, ...rest] = messages
  if (first?.role !== "user") return messages
  const named = { type: "text" as const, text: `The deck for this conversation is ${deck}.` }
  const content =
    typeof first.content === "string"
      ? [named, { type: "text" as const, text: first.content }]
      : [named, ...first.content]
  return [{ role: "user", content }, ...rest]
}

export type ModelCall = {
  readonly model: string
  readonly max_tokens: number
  readonly system: string
  readonly tools: readonly ModelTool[]
  readonly messages: readonly ModelInput[]
  readonly runContext?: AiraRunContext
  readonly metadata: { readonly user_id: string }
  readonly output_config: { readonly effort: AiraEffort }
}

export type ModelOpen =
  | { readonly ok: true; readonly request: string | null; readonly events: AsyncIterable<unknown> }
  | {
      readonly ok: false
      readonly request: string | null
      readonly status: number
      readonly type: string
      readonly message: string
    }

export type Transport = (call: ModelCall, key: string, signal: AbortSignal) => Promise<ModelOpen>

export type TokenCount = (call: ModelCall, key: string, signal: AbortSignal) => Promise<number | undefined>

export type AiraSettings = {
  readonly on: boolean
  readonly limits?: AiraLimits
  readonly key: string | undefined
  readonly secret: string | undefined
  readonly transport: Transport
  readonly count?: TokenCount
  readonly json?: JsonAsk
  readonly log?: (line: string) => void
  readonly model?: string
  readonly effort?: AiraEffort
}

type AiraHost = {
  readonly settings: AiraSettings | undefined
  readonly db: Sql
  readonly now: () => number
  readonly mint: () => string
  readonly closing: Closing
  readonly track?: Track
  readonly admin?: boolean
}

export type AiraAnswer = { readonly status: number; readonly body: unknown; readonly retryAfter?: number }

export type AiraLine =
  | AiraEvent
  | {
      readonly type: "end"
      readonly ok: true
      readonly stop: string
      readonly content: readonly ReplyBlock[]
      readonly usage: WeekUsage
    }
  | {
      readonly type: "end"
      readonly ok: false
      readonly refusal: "dropped" | "unavailable" | "overloaded"
      readonly usage: WeekUsage
    }

export type AiraStream = { readonly status: 200; readonly lines: AsyncIterable<AiraLine> }

type Asked = {
  readonly account: string
  readonly user: string
  readonly id: string
  readonly input: number
  readonly started: number
  readonly key: string
  readonly transport: Transport
  readonly call: ModelCall
}

type Reserved =
  | { readonly ok: true; readonly ledger: Stored }
  | { readonly ok: false; readonly refusal: "open" | "allowance" | "newcomers"; readonly ledger: Stored }
  | { readonly ok: false; readonly refusal: "rate"; readonly text: string; readonly retryAfter: number }

const noUsage = { search: 0, searchOn: false, usOnly: false } as const

function inputCeiling({ system, tools, messages, runContext }: ModelCall): number {
  const words = airaInputBytes(messages, runContext)
  return (
    bytesOf(system) +
    bytesOf(JSON.stringify(tools)) +
    words +
    screenshotsIn(messages).length * screenshotTokenCeiling +
    framing
  )
}

async function promptCeiling(
  { count, key }: { readonly count?: TokenCount; readonly key: string },
  call: ModelCall,
  signal: AbortSignal,
): Promise<number> {
  const counted = await count?.(call, key, signal)
  return counted !== undefined && Number.isSafeInteger(counted) && counted > 0 ? counted : inputCeiling(call)
}

function refuse(status: number, refusal: string, extra: Record<string, unknown> = {}): AiraAnswer {
  return { status, body: { ok: false, refusal, ...extra } }
}

type ClosedTurn = { readonly ledger: Stored; readonly charged?: number }
type TurnCompleted = Extract<Signal, { event: "aira_turn_completed" }>

function turnCompleted(outcome: string, charged: number, started: number, ended: number, model: string): TurnCompleted {
  return {
    event: "aira_turn_completed",
    timestamp: ended,
    properties: { outcome, cost_cents: charged / nanosPerCent, latency_ms: Math.max(0, ended - started), model },
  }
}

async function closeTurn(
  db: Sql,
  account: string,
  ledger: Stored,
  id: string,
  outcome: "settled" | "dropped",
  counts: Counts,
  now: number,
  cap: number = allowance,
): Promise<ClosedTurn> {
  const command = outcome === "settled" ? "settle" : "stop"
  const opened = await db.query<{ model: string | null }>("select model from session.aira_turn where id = $1", [id])
  const model = opened.rows[0]?.model ?? "unknown"
  const result = applied(ledger, { command, id, model, ...counts, ...noUsage }, cap)
  if (!result.accepted) return { ledger }
  const charged = result.ledger.spent - ledger.spent
  await writeLedger(db, account, result.ledger)
  await db.query(
    `update session.aira_turn set outcome = $2, charged = $3, ended = $4 where id = $1 and outcome = 'open'`,
    [id, outcome, charged, new Date(now)],
  )
  return { ledger: result.ledger, charged }
}

async function dropStale(
  db: Sql,
  account: string,
  id: string,
  now: number,
  stored?: Stored,
): Promise<{ readonly ledger: Stored; readonly completed: TurnCompleted } | undefined> {
  const found = await db.query<{ input: number; started: Date; model: string | null }>(
    "select input, started, model from session.aira_turn where id = $1 and outcome = 'open' and started <= $2",
    [id, new Date(now - staleTurn)],
  )
  const row = found.rows[0]
  if (row === undefined) return
  const started = row.started.getTime()
  const ended = started + staleTurn
  const ledger = stored ?? (await readLedger(db, account, now))
  const closed = await closeTurn(db, account, ledger, id, "dropped", unseenCounts(row.input, null), ended)
  if (closed.charged === undefined) return
  return {
    ledger: closed.ledger,
    completed: turnCompleted("dropped", closed.charged, started, ended, row.model ?? "unknown"),
  }
}

export async function sweepStaleTurns(db: Sql, now: number, track: Track): Promise<void> {
  const { rows } = await db.query<{ id: string; email: string }>(
    "select id, email from session.aira_turn where outcome = 'open' and started <= $1",
    [new Date(now - staleTurn)],
  )
  for (const { id, email } of rows) {
    const dropped = await withLock(db, email, (client) => dropStale(client, email, id, now))
    if (dropped !== undefined) track(email, dropped.completed)
  }
}

function unseenCounts(input: number, started: Reported | null): Counts {
  if (started === null) return { input: 0, output: airaMaxTokens, write5m: input, write1h: 0, read: 0 }
  return { input: started.input, output: airaMaxTokens, write5m: started.write5m, write1h: 0, read: started.read }
}

async function reserveTurn(
  { db, track, settings }: AiraHost,
  account: string,
  id: string,
  input: number,
  now: number,
  model: string,
): Promise<Reserved> {
  let completed: TurnCompleted | undefined
  const reserved = await withLock<Reserved>(db, account, async (client) => {
    const admission = admit(await lockedLog(client, account), "turn", now)
    if (!admission.ok) {
      return {
        ok: false,
        refusal: "rate",
        text: admission.text,
        retryAfter: Math.ceil((admission.resetsAt - now) / 1_000),
      }
    }
    const stored = await readLedger(client, account, now)
    const others = await sharedSpend(client, account, now)
    const dropped = stored.open === null ? undefined : await dropStale(client, account, stored.open.turn, now, stored)
    completed = dropped?.completed
    let ledger = turnOver(dropped?.ledger ?? stored, now)
    const command = {
      command: "reserve" as const,
      id,
      model,
      input,
      maxTokens: airaMaxTokens,
      coldPrefix: 0,
      ...noUsage,
    }
    const cap = Math.max(0, capOf(settings) - others.mailbox)
    let result = applied(ledger, command, cap)
    if (
      !result.accepted &&
      ledger.open === null &&
      ledger.spent > 0 &&
      usage({ ...ledger, spent: 0 }, command, cap).accepted
    ) {
      if (await autoResetCredits(client, account, now, `auto_${id}`)) {
        ledger = { ...ledger, spent: 0 }
        result = applied(ledger, command, cap)
      }
    }
    if (!result.accepted) {
      if (ledger !== stored) await writeLedger(client, account, ledger)
      const shown = { ...ledger, spent: ledger.spent + others.mailbox }
      return { ok: false, refusal: ledger.open === null ? "allowance" : "open", ledger: shown }
    }
    const ceiling = ceilingRefusal(settings, result.ledger, ledger, others)
    if (ceiling !== undefined) {
      if (ledger !== stored) await writeLedger(client, account, ledger)
      return { ok: false, ...ceiling }
    }
    await writeLedger(client, account, result.ledger)
    await writeLog(client, account, admission.log)
    await client.query(
      `insert into session.aira_turn (id, email, outcome, input, ceiling, started, model)
       values ($1, $2, 'open', $3, $4, $5, $6)`,
      [id, account, input, result.ledger.open?.hold ?? 0, new Date(now), model],
    )
    return { ok: true, ledger: result.ledger }
  })
  if (completed !== undefined) track?.(account, completed)
  return reserved
}

export async function settleTurn(
  db: Sql,
  account: string,
  id: string,
  outcome: "settled" | "dropped",
  counts: Counts,
  now: number,
  cap: number = allowance,
): Promise<ClosedTurn> {
  return withLock(db, account, async (client) => {
    const ledger = await readLedger(client, account, now)
    return closeTurn(client, account, ledger, id, outcome, counts, now, cap)
  })
}

async function releaseTurn(db: Sql, account: string, id: string, now: number): Promise<ClosedTurn> {
  return withLock(db, account, async (client) => {
    const ledger = await readLedger(client, account, now)
    const result = applied(ledger, { command: "release", id })
    if (!result.accepted) return { ledger }
    await writeLedger(client, account, result.ledger)
    await client.query(
      "update session.aira_turn set outcome = 'released', charged = 0, ended = $2 where id = $1 and outcome = 'open'",
      [id, new Date(now)],
    )
    return { ledger: result.ledger, charged: 0 }
  })
}

async function noteRequest(db: Sql, id: string, request: string | null): Promise<void> {
  if (request === null) return
  await db.query("update session.aira_turn set request = $2 where id = $1", [id, request])
}

function writeLine(line: string): void {
  process.stdout.write(`${line}\n`)
}

async function* answered(
  host: AiraHost,
  asked: Asked,
  log: (line: string) => void,
  followed: Followed,
): AsyncGenerator<AiraLine> {
  const { account, id, input } = asked
  const { signal } = followed
  try {
    const sent = !(await followed.stopped())
    let opened: ModelOpen = { ok: false, request: null, status: 0, type: "api_error", message: "" }
    if (sent) opened = await asked.transport(asked.call, asked.key, signal).catch(() => opened)
    await noteRequest(host.db, id, opened.request)
    const stopped = sent && signal.aborted
    const played: Played = opened.ok
      ? yield* play(opened.events)
      : stopped
        ? { kind: "dropped", started: null }
        : { kind: "released", refusal: overloaded(opened.status, opened.type) ? "overloaded" : "unavailable" }
    const ended = host.now()
    const cap = capOf(host.settings)
    let closed: ClosedTurn
    if (played.kind === "settled") closed = await settleTurn(host.db, account, id, "settled", played.counts, ended, cap)
    else if (played.kind === "dropped")
      closed = await settleTurn(host.db, account, id, "dropped", unseenCounts(input, played.started), ended)
    else closed = await releaseTurn(host.db, account, id, ended)
    const outcome = played.kind === "dropped" && signal.aborted ? "stopped" : played.kind
    log(`aira turn ${id} account ${asked.user} request ${opened.request ?? "none"} outcome ${outcome}`)
    if (closed.charged !== undefined) {
      host.track?.(account, turnCompleted(outcome, closed.charged, asked.started, ended, asked.call.model))
    }
    const usage = weekUsage(closed.ledger, cap)
    if (played.kind === "settled") {
      yield { type: "end", ok: true, stop: played.stop, content: played.content, usage }
      return
    }
    yield { type: "end", ok: false, refusal: played.refusal ?? "dropped", usage }
  } finally {
    await followed.done()
  }
}

function olderTabReview(raw: unknown): boolean {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return false
  return "review" in raw && !("messages" in raw) && "deck" in raw && readDeckId(raw.deck).ok
}

export async function airaTurn(
  host: AiraHost,
  account: string,
  country: string | string[] | undefined,
  raw: unknown,
  left: AbortSignal,
): Promise<AiraAnswer | AiraStream> {
  const settings = host.settings
  if (settings === undefined || !settings.on || settings.key === undefined || settings.secret === undefined) {
    return refuse(403, "off")
  }
  if ((settings.limits ?? hostedLimits).countries && !airaOffered(country)) return refuse(403, "country")
  if (olderTabReview(raw)) return refuse(410, "retired")
  const parsed = readTurn(raw)
  if (!parsed.ok) return refuse(400, "body")
  const { runContext } = parsed
  if (airaWordBytes(parsed.messages, runContext) > airaBodyCap) return refuse(413, "size")
  const followed = await host.closing.follow(account, parsed.ask, left)
  let answer: AiraAnswer | AiraStream | undefined
  try {
    answer = await admitted(
      host,
      { ...settings, key: settings.key, secret: settings.secret },
      account,
      {
        messages: airaMessages(parsed.deck, parsed.messages),
        ...(runContext === undefined ? {} : { runContext }),
        system: forAdmin(airaSystem, host.admin === true),
        tools: airaTools,
        effort: settings.effort ?? airaEffort,
      },
      followed,
    )
  } finally {
    if (answer === undefined || !("lines" in answer)) await followed.done()
  }
  return answer
}

async function admitted(
  host: AiraHost,
  settings: AiraSettings & { readonly key: string; readonly secret: string },
  account: string,
  turn: Pick<ModelCall, "messages" | "system" | "tools" | "runContext"> & { readonly effort: AiraEffort },
  followed: Followed,
): Promise<AiraAnswer | AiraStream> {
  let started = host.now()
  const id = host.mint()
  const user = accountId(settings.secret, account)
  const call: ModelCall = {
    model: settings.model ?? airaModel,
    max_tokens: airaMaxTokens,
    system: turn.system,
    tools: turn.tools,
    messages: turn.messages,
    ...(turn.runContext === undefined ? {} : { runContext: turn.runContext }),
    metadata: { user_id: user },
    output_config: { effort: turn.effort },
  }
  const input = await promptCeiling(settings, call, followed.signal)
  let reserved = await reserveTurn(host, account, id, input, started, call.model)
  if (!reserved.ok && reserved.refusal === "open") {
    await host.closing.closed(account, followed)
    started = host.now()
    reserved = await reserveTurn(host, account, id, input, started, call.model)
  }
  if (!reserved.ok && reserved.refusal === "rate") {
    return { ...refuse(429, "rate", { text: reserved.text }), retryAfter: reserved.retryAfter }
  }
  if (!reserved.ok) {
    if (reserved.refusal === "allowance") host.track?.(account, { event: "aira_limit_reached", properties: {} })
    return refuse(reserved.refusal === "open" ? 409 : 402, reserved.refusal, {
      usage: weekUsage(reserved.ledger, capOf(host.settings)),
    })
  }
  const asked = { account, user, id, input, started, key: settings.key, transport: settings.transport, call }
  return { status: 200, lines: answered(host, asked, settings.log ?? writeLine, followed) }
}
