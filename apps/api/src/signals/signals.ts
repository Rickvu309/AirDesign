import { createHmac } from "node:crypto"
import { inspect } from "node:util"
import { buildStamp, isExportFormat, viewTools } from "@airdesign/catalog"
import { blockOf } from "@airdesign/taste"
import { instrument, PostHog } from "@posthog/mcp"
import * as Sentry from "@sentry/node"
import { crashProperties, type Crash } from "./crash.js"

export type { Crash }

const text = (value: unknown): value is string => typeof value === "string"
const number = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value)
const boolean = (value: unknown): value is boolean => typeof value === "boolean"
const clientFormat = (value: unknown): value is string => typeof value === "string" && /^(none|\d{1,6})$/.test(value)
const refusal = (value: unknown): value is string => typeof value === "string" && /^[a-z][a-z0-9_-]{0,39}$/.test(value)
const routeName = (value: unknown): value is string =>
  typeof value === "string" && /^(none|(any|GET|POST) \/[A-Za-z0-9/._-]{0,80})$/.test(value)

const oneOf =
  (listed: readonly string[]) =>
  (value: unknown): value is string =>
    typeof value === "string" && listed.includes(value)
const truths = oneOf(["numbers-follow-data", "redraw-keeps-hand", "picture-named"])
const truthKinds = oneOf(["printed", "total", "changed", "unmarked", "fault", "folder", "r2", "other"])
const kitBlock = (value: unknown): value is string =>
  typeof value === "string" && (value === "none" || blockOf(value)?.name === value)

const allowed = {
  signed_up: {},
  deck_created: { source: (value: unknown) => value === "web" || value === "mcp" || value === "aira" },
  deck_exported: { slides: number, format: isExportFormat },
  aira_turn_completed: { outcome: text, cost_cents: number, latency_ms: number, model: text },
  aira_limit_reached: {},
  credits_waitlist_joined: {},
  pro_waitlist_joined: {},
  pro_waitlist_left: {},
  mcp_connected: { client: text },
  mcp_tool_called: { tool: text, ok: boolean, client: text, refusal },
  feedback_sent: { from: (value: unknown) => value === "person" || value === "agent" },
  deck_client: {
    format: clientFormat,
    surface: (value: unknown) => value === "app" || value === "chat" || value === "present" || value === "guest",
  },
  thread_delay: { worst_ms: number, p50_ms: number, p99_ms: number, held: number },
  thread_held: { held_ms: number, cpu_ms: number, route: routeName, tool: refusal, running: number },
  space_used: {
    database: number,
    edits: number,
    layers: number,
    edits_past_undo: number,
    pictures_in_edits: number,
    pictures_in_layers: number,
    originals: number,
    originals_unused: number,
    hidden_inner_shadow_layers: number,
    hidden_inner_shadow_decks: number,
  },
  truth_broken: { invariant: truths, kind: truthKinds, block: kitBlock, count: number },
} satisfies Record<string, Record<string, (value: unknown) => boolean>>

type Name = keyof typeof allowed
type Allowed<Event extends Name> = (typeof allowed)[Event]
type Checked<Check> = Check extends ((value: unknown) => value is infer Value) ? Value : never

type Properties<Event extends Name> = keyof Allowed<Event> extends never
  ? Record<string, never>
  : { readonly [Key in keyof Allowed<Event>]: Checked<Allowed<Event>[Key]> }

export type Signal = {
  [Event in Name]: { readonly event: Event; readonly properties: Properties<Event>; readonly timestamp?: number }
}[Name]

type Exact<Given extends Signal> = Given extends Signal
  ? Given & {
      readonly properties: Partial<Record<Exclude<keyof Given["properties"], keyof Properties<Given["event"]>>, never>>
    }
  : never

export type Track = <Given extends Signal>(email: string | undefined, signal: Given & Exact<Given>) => void

type Settings = {
  readonly key?: string | undefined
  readonly host?: string | undefined
  readonly internalEmails?: string | undefined
  readonly secret?: string | undefined
  readonly commit?: string | undefined
}

export type ReportCrash = (crash: Crash) => void
export type InstrumentMcp = (server: unknown, email: string, client: string) => void
export type Signals = Track & {
  readonly drain: () => Promise<void>
  readonly crash: ReportCrash
  readonly mcp: InstrumentMcp
}
const noSignals: Signals = Object.assign(() => undefined, {
  drain: async () => {},
  crash: () => undefined,
  mcp: () => undefined,
})
const withheldMcpProperties = [
  "$mcp_parameters",
  "$mcp_response",
  "$mcp_intent",
  "$mcp_error_message",
  "$mcp_client_user_agent",
]
const viewToolNames = new Set<unknown>(Object.values(viewTools))
const sendBound = 2_000
const apiDistinctId = "airdesign-api"

export function refusalOf(ok: boolean, code: string | undefined): string {
  if (ok) return "none"
  return refusal(code) ? code : "other"
}

export function accountId(secret: string, account: string): string {
  return createHmac("sha256", secret).update(account).digest("hex")
}

function permitted({ event, properties }: Signal): boolean {
  if (!Object.hasOwn(allowed, event) || typeof properties !== "object" || properties === null) return false
  const checks = Object.entries(allowed[event])
  return (
    Object.keys(properties).length === checks.length &&
    checks.every(([key, check]) => Object.hasOwn(properties, key) && check(Reflect.get(properties, key)))
  )
}

export function createSignals({ key, host, internalEmails, secret, commit }: Settings): Signals {
  if (!key) return noSignals
  if (!secret) {
    process.stderr.write("signals require AIRA_USER_SECRET\n")
    return noSignals
  }
  const ingestion = (host || "https://us.i.posthog.com").replace(/\/+$/, "")
  const endpoint = `${ingestion}/i/v0/e/`
  const mcpClient = new PostHog(key, { host: ingestion, disableGeoip: true })
  const internal = new Set((internalEmails ?? "").split(",").map((email) => email.trim().toLowerCase()))
  const pending = new Set<Promise<void>>()
  const { commit: built, version } = buildStamp(commit)
  const stamped = { commit: built, version }

  const isInternal = (email: string) => internal.has(email.toLowerCase())

  const send = async (event: string, body: object): Promise<void> => {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        redirect: "error",
        signal: AbortSignal.timeout(sendBound),
        body: JSON.stringify({ api_key: key, event, ...body }),
      })
      if (!response.ok) process.stderr.write(`signals ${event} failed: HTTP ${response.status}\n`)
      await response.body?.cancel()
    } catch {
      process.stderr.write(`signals ${event} could not reach PostHog\n`)
    }
  }

  const keep = (sending: Promise<void>) => {
    pending.add(sending)
    const forget = () => pending.delete(sending)
    void sending.then(forget, forget)
  }

  const track: Track = (email, signal) => {
    if (!permitted(signal)) return
    keep(
      send(signal.event, {
        distinct_id: email === undefined ? apiDistinctId : accountId(secret, email),
        ...(signal.timestamp === undefined ? {} : { timestamp: new Date(signal.timestamp).toISOString() }),
        properties: {
          ...signal.properties,
          ...stamped,
          internal: email === undefined ? false : isInternal(email),
          $process_person_profile: false,
          $geoip_disable: true,
        },
      }),
    )
  }

  const crash: ReportCrash = (given) => {
    const properties = crashProperties(given)
    if (properties === undefined) return
    const { email } = given
    keep(
      send("$exception", {
        distinct_id: email === undefined ? apiDistinctId : accountId(secret, email),
        properties: {
          ...properties,
          ...stamped,
          internal: email === undefined ? false : isInternal(email),
          $process_person_profile: false,
          $geoip_disable: true,
        },
      }),
    )
  }

  const mcp: InstrumentMcp = (server, email, client) => {
    instrument(server, mcpClient, {
      context: false,
      captureModel: false,
      enableConversationId: false,
      enableExceptionAutocapture: false,
      identify: { distinctId: accountId(secret, email) },
      clientInfo: () => ({ name: client }),
      eventProperties: async () => ({ ...stamped, internal: isInternal(email), $geoip_disable: true }),
      eventOptions: async () => ({ process_person_profile: false }),
      beforeSend: (event) => {
        const properties = event.properties ?? {}
        if (viewToolNames.has(properties.$mcp_tool_name)) return null
        for (const property of withheldMcpProperties) delete properties[property]
        if (event.event === "$mcp_unknown_tool") {
          properties.$mcp_tool_name = "unknown"
          properties.$mcp_resource_name = "unknown"
        }
        return event
      },
    })
  }

  async function drain(): Promise<void> {
    let timer: NodeJS.Timeout | undefined
    const deadline = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, sendBound)
    })
    await Promise.race([Promise.allSettled([...pending, mcpClient.flush()]), deadline])
    clearTimeout(timer)
  }

  return Object.assign(track, { drain, crash, mcp })
}

export function exitOnCrash(signals: Signals, exit: (code: number) => void = process.exit): (error: unknown) => void {
  let exiting = false
  return (error) => {
    if (!exiting) process.stderr.write(`${inspect(error)}\n`)
    if (error instanceof Error && error.stack !== undefined) {
      signals.crash({ source: "api", type: error.name, stack: error.stack, handled: false })
    }
    Sentry.captureException(error)
    if (exiting) return
    exiting = true
    const leave = () => exit(1)
    Promise.allSettled([signals.drain(), Sentry.flush(sendBound)]).then(leave, leave)
  }
}
