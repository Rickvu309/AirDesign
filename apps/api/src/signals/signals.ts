import { createHmac } from "node:crypto"

const text = (value: unknown): value is string => typeof value === "string"
const number = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value)
const boolean = (value: unknown): value is boolean => typeof value === "boolean"

const allowed = {
  signed_up: {},
  deck_created: { source: (value: unknown) => value === "web" || value === "mcp" || value === "aira" },
  deck_exported: { slides: number },
  aira_turn_completed: { outcome: text, cost_cents: number, latency_ms: number, model: text },
  aira_limit_reached: {},
  credits_waitlist_joined: {},
  mcp_connected: { client: text },
  mcp_tool_called: { tool: text, ok: boolean, client: text },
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

type Signals = Track & { readonly drain: () => Promise<void> }
const noSignals: Signals = Object.assign(() => undefined, { drain: async () => {} })
const sendBound = 2_000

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

  const send = async (email: string, signal: Signal): Promise<void> => {
    if (!permitted(signal)) return
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        redirect: "error",
        signal: AbortSignal.timeout(sendBound),
        body: JSON.stringify({
          api_key: key,
          event: signal.event,
          distinct_id: accountId(secret, email),
          ...(signal.timestamp === undefined ? {} : { timestamp: new Date(signal.timestamp).toISOString() }),
          properties: {
            ...signal.properties,
            internal: internal.has(email.toLowerCase()),
            $process_person_profile: false,
            $geoip_disable: true,
          },
        }),
      })
      if (!response.ok) process.stderr.write(`signals ${signal.event} failed: HTTP ${response.status}\n`)
      await response.body?.cancel()
    } catch {
      process.stderr.write(`signals ${signal.event} could not reach PostHog\n`)
    }
  }

  const track: Track = (email, signal) => {
    const sending = send(email, signal)
    pending.add(sending)
    const forget = () => pending.delete(sending)
    void sending.then(forget, forget)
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

  return Object.assign(track, { drain })
}
