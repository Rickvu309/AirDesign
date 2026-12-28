import { airaRoutes, keptHeader, requestAtHeader, type ModelMessage, type ReplyBlock } from "@airdesign/catalog"
import type { EarlyCalls } from "@/aira/aira-early"
import type { AiraEnd, AiraEvent } from "@/aira/aira-loop"
import { airaLine, bodyLines, weekUsage, type WeekUsage } from "@/aira/aira-wire"
import { fieldsOf } from "@/lib/fields-of"

type Turned =
  | {
      readonly kind: "replied"
      readonly stop: string
      readonly content: readonly ReplyBlock[]
      readonly usage?: WeekUsage | undefined
      readonly lost?: true
    }
  | { readonly kind: "wait"; readonly ms: number }
  | { readonly kind: "dropped"; readonly end: AiraEnd; readonly usage?: WeekUsage | undefined }
  | { readonly kind: "ended"; readonly end: AiraEnd; readonly usage?: WeekUsage | undefined }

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

type Context = { readonly messages: readonly ModelMessage[]; readonly requestAt: number }

const keptTurns = new WeakMap<ModelMessage, { readonly after: string; readonly messages: readonly ModelMessage[] }>()

function sinceKept(messages: readonly ModelMessage[]) {
  for (const last of [messages.at(-1), messages.at(-3)]) {
    const kept = last === undefined ? undefined : keptTurns.get(last)
    if (kept?.messages.every((message, at) => message === messages[at]) === true)
      return { after: kept.after, messages: messages.slice(kept.messages.length) }
  }
  return undefined
}

const notKept: ReadonlySet<number> = new Set([400, 412])

type TextBatcher = {
  readonly push: (text: string) => void
  readonly flush: () => void
}

function batchText(update: ((event: AiraEvent) => void) | undefined): TextBatcher {
  if (update === undefined) return { push: () => undefined, flush: () => undefined }
  let pending = ""
  let frame: number | undefined
  const schedule = typeof globalThis.requestAnimationFrame === "function" ? globalThis.requestAnimationFrame : undefined
  const unschedule = typeof globalThis.cancelAnimationFrame === "function" ? globalThis.cancelAnimationFrame : undefined
  const flush = () => {
    if (frame !== undefined) {
      unschedule?.(frame)
      frame = undefined
    }
    if (pending === "") return
    const text = pending
    pending = ""
    update({ type: "text", text })
  }
  const push = (text: string) => {
    if (text === "") return
    if (schedule === undefined) {
      update({ type: "text", text })
      return
    }
    pending += text
    if (frame === undefined) {
      frame = schedule(() => {
        frame = undefined
        if (pending === "") return
        const chunk = pending
        pending = ""
        update({ type: "text", text: chunk })
      })
    }
  }
  return { push, flush }
}

async function takeTurn(
  send: typeof fetch,
  ask: string,
  deck: string,
  { messages, requestAt }: Context,
  signal: AbortSignal,
  update?: (event: AiraEvent) => void,
  early?: EarlyCalls,
): Promise<Turned> {
  const cut: Turned = { kind: "dropped", end: "connection-lost" }
  const textBatch = batchText(update)
  try {
    const post = (body: { readonly after?: string; readonly messages: readonly ModelMessage[] }) =>
      send(airaRoutes.turn.path, {
        method: airaRoutes.turn.method,
        headers: { "content-type": "application/json", [requestAtHeader]: String(requestAt) },
        body: JSON.stringify({ deck, ...body, ask }),
        signal,
      })
    const since = sinceKept(messages)
    let response = await post(since ?? { messages })
    if (since !== undefined && notKept.has(response.status)) response = await post({ messages })
    if (response.status !== 200 || response.body === null) return await refusedTurn(response)
    const after = response.headers.get(keptHeader)
    const last = messages.at(-1)
    if (after !== null && last !== undefined) keptTurns.set(last, { after, messages })
    for await (const text of bodyLines(response.body)) {
      const line = airaLine(text)
      if (line === undefined) continue
      if (line.type === "text") {
        early?.text(line.text)
        textBatch.push(line.text)
      } else if (line.type === "tool-start") {
        textBatch.flush()
        update?.(line)
      } else if (line.type === "tool") {
        textBatch.flush()
        const { input, summary, ...call } = line
        update?.({ ...call, ...(summary === undefined ? {} : { summary }) })
        early?.call({ type: "tool_use", id: call.id, name: call.name, input })
      } else if (signal.aborted) return { kind: "ended", end: "stopped", usage: line.usage }
      else if (line.ok) return { kind: "replied", stop: line.stop, content: line.content, usage: line.usage }
      else if (line.refusal === "dropped") return { kind: "dropped", end: "connection-lost", usage: line.usage }
      else if (line.refusal === "unavailable") return { kind: "dropped", end: "failed", usage: line.usage }
      else return { kind: "ended", end: line.refusal === "overloaded" ? "overloaded" : "failed", usage: line.usage }
    }
  } catch {
    return signal.aborted ? { kind: "ended", end: "stopped" } : cut
  } finally {
    textBatch.flush()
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
  context: Context,
  signal: AbortSignal,
  update?: (event: AiraEvent) => void,
  dropped?: () => void,
  early?: EarlyCalls,
): Promise<Exclude<Turned, { kind: "wait" | "dropped" }>> {
  let retries = early?.again === true ? 1 : 0
  let neverSent = true
  while (!signal.aborted) {
    const taken = await takeTurn(send, ask, deck, context, signal, update, early)
    if (taken.kind === "dropped") neverSent = false
    const stillOpen = retries > 0 && taken.kind === "ended" && taken.end === "turn-open"
    const turned: Turned = stillOpen ? { kind: "dropped", end: "connection-lost", usage: taken.usage } : taken
    const cut = turned.kind === "dropped" || (turned.kind === "ended" && !signal.aborted)
    const written = cut ? early?.written() : undefined
    if (cut && written !== undefined)
      return { kind: "replied", stop: "tool_use", content: written, usage: turned.usage, lost: true }
    if (turned.kind === "replied" || turned.kind === "ended") return turned
    if (turned.kind === "dropped") {
      early?.forget()
      const wait = droppedRetryWaits[retries]
      if (wait === undefined) return { kind: "ended", end: neverSent ? "turn-open" : turned.end, usage: turned.usage }
      retries += 1
      dropped?.()
      await waitForTurn(wait, signal)
    } else await waitForTurn(turned.ms, signal)
  }
  return { kind: "ended", end: "stopped" }
}
