import { airaRoutes, type ModelMessage, type ReplyBlock } from "@airdesign/catalog"
import type { AiraEnd, AiraEvent } from "@/aira/aira-loop"
import { airaLine, bodyLines, weekUsage, type WeekUsage } from "@/aira/aira-wire"
import { fieldsOf } from "@/lib/fields-of"

type Turned =
  | { readonly kind: "replied"; readonly content: readonly ReplyBlock[]; readonly usage: WeekUsage }
  | { readonly kind: "wait"; readonly ms: number }
  | { readonly kind: "ended"; readonly end: AiraEnd; readonly usage?: WeekUsage | undefined }

async function refusedTurn(response: Response): Promise<Turned> {
  const body = fieldsOf(await response.json().catch(() => undefined))
  const usage = weekUsage(body?.usage)
  if (response.status === 429 && body?.refusal === "rate") {
    const seconds = Number(response.headers.get("retry-after"))
    if (Number.isSafeInteger(seconds) && seconds > 0 && seconds <= 300) return { kind: "wait", ms: seconds * 1_000 }
  }
  if (response.status === 402) return { kind: "ended", end: "out-of-usage", usage }
  if (response.status === 401) return { kind: "ended", end: "signed-out", usage }
  if (response.status === 403 && body?.refusal === "country") return { kind: "ended", end: "country", usage }
  if (response.status === 403 && body?.refusal === "off") return { kind: "ended", end: "off", usage }
  if (response.status === 400) return { kind: "ended", end: "malformed", usage }
  return { kind: "ended", end: "failed", usage }
}

export async function takeTurn(
  send: typeof fetch,
  ask: string,
  deck: string,
  messages: readonly ModelMessage[],
  signal: AbortSignal,
  update: (event: AiraEvent) => void,
): Promise<Turned> {
  const cut: Turned = { kind: "ended", end: "failed" }
  try {
    const response = await send(airaRoutes.turn.path, {
      method: airaRoutes.turn.method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deck, messages, ask }),
      signal,
    })
    if (response.status !== 200 || response.body === null) return await refusedTurn(response)
    for await (const text of bodyLines(response.body)) {
      const line = airaLine(text)
      if (line === undefined) continue
      if (line.type === "text") update({ type: "text", text: line.text })
      else if (line.type === "tool") update({ type: "tool", id: line.id, name: line.name })
      else if (line.ok) return { kind: "replied", content: line.content, usage: line.usage }
      else return { kind: "ended", end: "failed", usage: line.usage }
    }
  } catch {
    return signal.aborted ? { kind: "ended", end: "stopped" } : cut
  }
  return signal.aborted ? { kind: "ended", end: "stopped" } : cut
}
