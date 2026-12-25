export type LimitKind = "deck" | "tool" | "turn" | "template" | "logo" | "client"

export type CallerLog = {
  readonly events: readonly { readonly kind: LimitKind; readonly at: number; readonly agent?: string }[]
}

type AdmissionText =
  | `Five files in one minute. The next file can open in ${string} seconds.`
  | `Three hundred tool calls in five minutes. The next tool call can run in ${string} seconds.`
  | `Six hundred tool calls in five minutes from this account's agents. The next tool call can run in ${string} seconds.`
  | `One hundred twenty turns in five minutes. The next turn can start in ${string} seconds.`
  | `Ten new templates in one hour. The next template can start in ${string} seconds.`
  | `${string} new brand lookups in one hour. The next lookup can run in ${string} seconds.`
  | `Twenty new agent connections in one hour. The next can start in ${string} seconds.`

export type Admission =
  | { readonly ok: true; readonly log: CallerLog }
  | { readonly ok: false; readonly log: CallerLog; readonly text: AdmissionText; readonly resetsAt: number }

const limitOf = {
  deck: 5,
  tool: 300,
  turn: 120,
  template: 10,
  logo: 120,
  client: 20,
} as const

const accountTools = 600

const windowOf = {
  deck: 60_000,
  tool: 300_000,
  turn: 300_000,
  template: 3_600_000,
  logo: 3_600_000,
  client: 3_600_000,
} as const

export function emptyLog(): CallerLog {
  return { events: [] }
}

function wholeSeconds(now: number, resetsAt: number): number {
  const seconds = Math.ceil((resetsAt - now) / 1000)
  if (seconds < 1) return 1
  return seconds
}

function sentence(kind: LimitKind, now: number, resetsAt: number, account: boolean, most: number): AdmissionText {
  const seconds = String(wholeSeconds(now, resetsAt))
  if (kind === "logo")
    return `${String(most)} new brand lookups in one hour. The next lookup can run in ${seconds} seconds.`
  if (account)
    return `Six hundred tool calls in five minutes from this account's agents. The next tool call can run in ${seconds} seconds.`
  if (kind === "deck") return `Five files in one minute. The next file can open in ${seconds} seconds.`
  if (kind === "tool")
    return `Three hundred tool calls in five minutes. The next tool call can run in ${seconds} seconds.`
  if (kind === "template") return `Ten new templates in one hour. The next template can start in ${seconds} seconds.`
  if (kind === "client") return `Twenty new agent connections in one hour. The next can start in ${seconds} seconds.`
  return `One hundred twenty turns in five minutes. The next turn can start in ${seconds} seconds.`
}

function live(log: CallerLog, now: number): CallerLog {
  const events = log.events.filter((event) => now - event.at < windowOf[event.kind])
  if (events.length === log.events.length) return log
  return { events }
}

function oldest(events: CallerLog["events"]): number {
  return Math.min(...events.map((event) => event.at))
}

function refused(
  kind: LimitKind,
  log: CallerLog,
  now: number,
  from: number,
  account: boolean,
  most: number,
): Admission {
  const resetsAt = from + windowOf[kind]
  return { ok: false, log, text: sentence(kind, now, resetsAt, account, most), resetsAt }
}

export function admit(
  log: CallerLog,
  kind: LimitKind,
  now: number,
  agent?: string,
  most: number = limitOf[kind],
): Admission {
  const current = live(log, now)
  const counted = current.events.filter((event) => event.kind === kind)
  const own = kind === "tool" ? counted.filter((event) => event.agent === agent) : counted
  if (own.length >= most) return refused(kind, current, now, oldest(own), false, most)
  if (kind === "tool" && counted.length >= accountTools) return refused(kind, current, now, oldest(counted), true, most)
  const event = agent === undefined ? { kind, at: now } : { kind, at: now, agent }
  return { ok: true, log: { events: [...current.events, event] } }
}
