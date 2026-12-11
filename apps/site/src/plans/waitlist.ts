import { readEmail, waitlistRoutes } from "@airdesign/catalog"

export const leaveTokenKey = "airdesign.pro-waitlist"

const english = new Intl.PluralRules("en")

export const waitlistCopy = {
  label: "Email for the Pro waitlist",
  placeholder: "me@example.com",
  join: "Join the waitlist",
  joining: "Joining…",
  joined: "You're on the waitlist",
  later: "We'll email you when Pro opens.",
  leave: "Leave the waitlist",
  left: "You left the waitlist.",
  refused: "Use an email like me@example.com.",
  failed: "Unable to join the waitlist. Try again.",
  leaveFailed: "Unable to leave the waitlist. Try again.",
} as const

export function busyFor(minutes: number | undefined): string {
  if (minutes === undefined) return "Unable to join right now. Try again in a few minutes."
  return english.select(minutes) === "one"
    ? `Unable to join right now. Try again in ${String(minutes)} minute.`
    : `Unable to join right now. Try again in ${String(minutes)} minutes.`
}

export function readLeaveToken(): string | null {
  try {
    return localStorage.getItem(leaveTokenKey)
  } catch {
    return null
  }
}

function keepLeaveToken(token: string | null): void {
  try {
    if (token === null) localStorage.removeItem(leaveTokenKey)
    else localStorage.setItem(leaveTokenKey, token)
  } catch {
    return
  }
}

async function posted(apiBase: string, path: string, body: object): Promise<Response | null> {
  try {
    return await fetch(`${apiBase}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(body),
    })
  } catch {
    return null
  }
}

async function answerOf(response: Response): Promise<Record<string, unknown>> {
  const body: unknown = await response.json().catch(() => null)
  return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {}
}

function minutesOf(body: Record<string, unknown>): number | undefined {
  const { minutes } = body
  return typeof minutes === "number" && Number.isInteger(minutes) && minutes > 0 && minutes <= 1440
    ? minutes
    : undefined
}

export type JoinAnswer =
  | { readonly joined: true }
  | { readonly joined: false; readonly message: string; readonly badAddress: boolean }

const notJoined = (message: string): JoinAnswer => ({ joined: false, message, badAddress: false })
const refusedAddress: JoinAnswer = { joined: false, message: waitlistCopy.refused, badAddress: true }

export async function joinWaitlist(apiBase: string, email: string): Promise<JoinAnswer> {
  const checked = readEmail({ email })
  if (!checked.ok) return refusedAddress
  const response = await posted(apiBase, waitlistRoutes.join.path, { email: checked.email })
  if (response === null) return notJoined(waitlistCopy.failed)
  const body = await answerOf(response)
  if (response.status === 200 && typeof body.token === "string") {
    keepLeaveToken(body.token)
    return { joined: true }
  }
  if (response.status === 400) return refusedAddress
  if (response.status === 429) return notJoined(busyFor(minutesOf(body)))
  return notJoined(waitlistCopy.failed)
}

export async function leaveWaitlist(apiBase: string): Promise<boolean> {
  const token = readLeaveToken()
  if (token === null) return true
  const response = await posted(apiBase, waitlistRoutes.leave.path, { token })
  if (response === null || (response.status !== 200 && response.status !== 400)) return false
  keepLeaveToken(null)
  return true
}
