import { createHmac } from "node:crypto"
import { inspect } from "node:util"
import * as Sentry from "@sentry/node"
import { crashProperties, type Crash } from "./crash.js"

export type { Crash }

const text = (value: unknown): value is string => typeof value === "string"
const number = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value)
const boolean = (value: unknown): value is boolean => typeof value === "boolean"
const refusal = (value: unknown): value is string => typeof value === "string" && /^[a-z][a-z0-9_-]{0,39}$/.test(value)

const allowed = {
  signed_up: {},
  deck_created: { source: (value: unknown) => value === "web" || value === "mcp" || value === "aira" },
  deck_exported: { slides: number },
  aira_turn_completed: { outcome: text, cost_cents: number, latency_ms: number, model: text },
  aira_limit_reached: {},
  credits_waitlist_joined: {},
  mcp_connected: { client: text },
  mcp_tool_called: { tool: text, ok: boolean, client: text, refusal },
  feedback_sent: { from: (value: unknown) => value === "person" || value === "agent" },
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

export type Track = <Given extends Signal>(email: string, signal: Given & Exact<Given>) => void

type Settings = {
  readonly key?: string | undefined
  readonly host?: string | undefined
  readonly internalEmails?: string | undefined
  readonly secret?: string | undefined
}

export type ReportCrash = (crash: Crash) => void
type Signals = Track & { readonly drain: () => Promise<void>; readonly crash: ReportCrash }
const noSignals: Signals = Object.assign(() => undefined, { drain: async () => {}, crash: () => undefined })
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

export function createSignals({ key, host, internalEmails, secret }: Settings): Signals {
  if (!key) return noSignals
  if (!secret) {
    process.stderr.write("signals require AIRA_USER_SECRET\n")
    return noSignals
  }
  const endpoint = `${(host || "https://us.i.posthog.com").replace(/\/+$/, "")}/i/v0/e/`
  const internal = new Set((internalEmails ?? "").split(",").map((email) => email.trim().toLowerCase()))
  const pending = new Set<Promise<void>>()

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
        distinct_id: accountId(secret, email),
        ...(signal.timestamp === undefined ? {} : { timestamp: new Date(signal.timestamp).toISOString() }),
        properties: {
          ...signal.properties,
          internal: isInternal(email),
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
          internal: email === undefined ? false : isInternal(email),
          $process_person_profile: false,
          $geoip_disable: true,
        },
      }),
    )
  }

  async function drain(): Promise<void> {
    if (pending.size === 0) return
    let timer: NodeJS.Timeout | undefined
    const deadline = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, sendBound)
    })
    await Promise.race([Promise.allSettled(pending), deadline])
    clearTimeout(timer)
  }

  return Object.assign(track, { drain, crash })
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
    void Promise.allSettled([signals.drain(), Sentry.flush(sendBound)]).finally(() => exit(1))
  }
}
