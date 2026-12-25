type Kept = {
  readonly account: string
  readonly messages: readonly unknown[]
  readonly bytes: number
}

const keptFor = 15 * 60_000
const keptBytes = 48_000_000
const keptEach = 4

const wide = /[\u0100-\uffff]/

function memoryOf(messages: readonly unknown[]): number {
  let bytes = 0
  const left: unknown[] = [messages]
  while (left.length > 0) {
    const value = left.pop()
    if (typeof value === "string") bytes += 24 + value.length * (wide.test(value) ? 2 : 1)
    else if (typeof value === "object" && value !== null) {
      const inner: readonly unknown[] = Object.values(value)
      bytes += 64 + 8 * inner.length
      for (const each of inner) left.push(each)
    }
  }
  return bytes
}

export function openKeptTurns(limits: { readonly keepFor?: number; readonly bytes?: number } = {}) {
  const { keepFor = keptFor, bytes: cap = keptBytes } = limits
  const turns = new Map<string, Kept>()
  let held = 0

  function drop(id: string) {
    held -= turns.get(id)?.bytes ?? 0
    turns.delete(id)
  }

  return {
    keep(id: string, account: string, turn: unknown): string {
      const { messages } = turn as { readonly messages: readonly unknown[] }
      const bytes = memoryOf(messages)
      turns.set(id, { account, messages, bytes })
      held += bytes
      setTimeout(() => drop(id), keepFor).unref()
      const own = [...turns].filter(([, turn]) => turn.account === account)
      for (const [each] of own.slice(0, -keptEach)) drop(each)
      for (const each of turns.keys()) {
        if (held <= cap) break
        drop(each)
      }
      return id
    },
    whole(account: string, raw: unknown): unknown {
      if (typeof raw !== "object" || raw === null || !("after" in raw)) return raw
      const { after, ...body } = raw as { readonly after: unknown; readonly messages?: unknown }
      const kept = typeof after === "string" ? turns.get(after) : undefined
      if (kept?.account !== account || !Array.isArray(body.messages)) return undefined
      return { ...body, messages: [...kept.messages, ...(body.messages as readonly unknown[])] }
    },
  }
}
