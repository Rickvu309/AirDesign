import {
  airaRoutes,
  type AiraRunContext,
  type ModelMessage,
  type ReplyBlock,
  type ReviewRequest,
} from "@airdesign/catalog"
import type { AiraEnd, AiraEvent } from "@/aira/aira-loop"
import { airaLine, bodyLines, weekUsage, type WeekUsage } from "@/aira/aira-wire"
import { fieldsOf } from "@/lib/fields-of"

type Turned =
  | {
      readonly kind: "replied"
      readonly stop: string
      readonly content: readonly ReplyBlock[]
      readonly usage: WeekUsage
    }
  | { readonly kind: "wait"; readonly ms: number }
  | { readonly kind: "dropped"; readonly end: AiraEnd; readonly usage?: WeekUsage | undefined }
  | { readonly kind: "ended"; readonly end: AiraEnd; readonly usage?: WeekUsage | undefined }

type TurnInput =
  | { readonly messages: readonly ModelMessage[]; readonly runContext?: AiraRunContext }
  | { readonly review: ReviewRequest }

async function refusedTurn(response: Response): Promise<Turned> {
  const body = fieldsOf(await response.json().catch(() => undefined))
  const usage = weekUsage(body?.usage)
  if (response.status === 429 && body?.refusal === "rate") {
    const seconds = Number(response.headers.get("retry-after"))
    if (Number.isSafeInteger(seconds) && seconds > 0 && seconds <= 300) return { kind: "wait", ms: seconds * 1_000 }
  }
  if (response.status === 402 && body?.refusal === "newcomers") return { kind: "ended", end: "newcomers", usage }
  if (response.status === 402) return { kind: "ended", end: "out-of-usage", usage }
  if (response.status === 409 && body?.refusal === "open") return { kind: "ended", end: "turn-open", usage }
  if (response.status === 401) return { kind: "ended", end: "signed-out", usage }
  if (response.status === 403 && body?.refusal === "country") return { kind: "ended", end: "country", usage }
  if (response.status === 403 && body?.refusal === "off") return { kind: "ended", end: "off", usage }
  if (response.status === 400) return { kind: "ended", end: "malformed", usage }
  return { kind: "ended", end: "failed", usage }
}

async function takeTurn(
  send: typeof fetch,
  ask: string,
  deck: string,
  input: TurnInput,
  signal: AbortSignal,
  update?: (event: AiraEvent) => void,
): Promise<Turned> {
  const cut: Turned = { kind: "dropped", end: "connection-lost" }
  try {
    const response = await send(airaRoutes.turn.path, {
      method: airaRoutes.turn.method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deck, ...input, ask }),
      signal,
    })
    if (response.status !== 200 || response.body === null) return await refusedTurn(response)
    for await (const text of bodyLines(response.body)) {
      const line = airaLine(text)
      if (line === undefined) continue
      if (line.type === "text") update?.({ type: "text", text: line.text })
      else if (line.type === "tool") update?.({ type: "tool", id: line.id, name: line.name })
      else if (signal.aborted) return { kind: "ended", end: "stopped", usage: line.usage }
      else if (line.ok) return { kind: "replied", stop: line.stop, content: line.content, usage: line.usage }
      else if (line.refusal === "dropped") return { kind: "dropped", end: "connection-lost", usage: line.usage }
      else if (line.refusal === "unavailable") return { kind: "dropped", end: "failed", usage: line.usage }
      else return { kind: "ended", end: line.refusal === "overloaded" ? "overloaded" : "failed", usage: line.usage }
    }
  } catch {
    return signal.aborted ? { kind: "ended", end: "stopped" } : cut
  }
  return signal.aborted ? { kind: "ended", end: "stopped" } : cut
}

function waitForTurn(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve()
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer)
      signal.removeEventListener("abort", finish)
      resolve()
    }
    const timer = setTimeout(finish, ms)
    signal.addEventListener("abort", finish, { once: true })
  })
}

const droppedRetryWaits = [2_000, 5_000, 10_000]

export async function nextTurn(
  send: typeof fetch,
  ask: string,
  deck: string,
  input: TurnInput,
  signal: AbortSignal,
  update?: (event: AiraEvent) => void,
  dropped?: () => void,
): Promise<Exclude<Turned, { kind: "wait" | "dropped" }>> {
  let retries = 0
  while (!signal.aborted) {
    const taken = await takeTurn(send, ask, deck, input, signal, update)
    const stillOpen = retries > 0 && taken.kind === "ended" && taken.end === "turn-open"
    const turned: Turned = stillOpen ? { kind: "dropped", end: "connection-lost", usage: taken.usage } : taken
    if (turned.kind === "replied" || turned.kind === "ended") return turned
    if (turned.kind === "dropped") {
      const wait = droppedRetryWaits[retries]
      if (wait === undefined) return { kind: "ended", end: turned.end, usage: turned.usage }
      retries += 1
      dropped?.()
      await waitForTurn(wait, signal)
    } else await waitForTurn(turned.ms, signal)
  }
  return { kind: "ended", end: "stopped" }
}
