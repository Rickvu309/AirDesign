type Copy = { readonly id: string; readonly rev: number; readonly chosen: number }

type Heard = Copy | { readonly id: string; readonly left: true }

export type CopyLine = {
  readonly postMessage: (heard: Heard) => void
  readonly close: () => void
  onmessage: ((event: MessageEvent<Heard>) => void) | null
}

type Page = Partial<Pick<EventTarget, "addEventListener" | "removeEventListener">>

type Options = {
  readonly open?: (name: string) => CopyLine
  readonly born?: number
  readonly mint?: () => string
  readonly page?: Page
}

const newer = (one: Copy, other: Copy) =>
  (one.rev - other.rev || one.chosen - other.chosen || (one.id > other.id ? 1 : -1)) > 0

export type NewestCopy = ReturnType<typeof newestCopy>

export function newestCopy({
  open = (name) => new BroadcastChannel(name),
  born = performance.timeOrigin,
  mint = crypto.randomUUID,
  page = globalThis,
}: Options = {}) {
  const id = mint.call(crypto)
  const watchers = new Set<() => void>()
  let turn = new AbortController()
  let woken: Promise<void> | undefined
  let wake = () => {}
  let take = () => {}
  const rest = (resting: boolean) => {
    if (resting === (woken !== undefined)) return
    if (resting) {
      woken = new Promise((resolve) => (wake = resolve))
      turn.abort()
    } else {
      woken = undefined
      turn = new AbortController()
      wake()
    }
    for (const watcher of watchers) watcher()
  }
  return {
    resting: () => woken !== undefined,
    subscribe: (watcher: () => void) => {
      watchers.add(watcher)
      return () => watchers.delete(watcher)
    },
    take: () => take(),
    join(deck: string, rev: number): () => void {
      let line: CopyLine
      try {
        line = open(`airdesign-view:${deck}`)
      } catch {
        return () => {}
      }
      const others = new Map<string, Copy>()
      let own: Copy = { id, rev, chosen: born }
      const settle = () => rest([...others.values()].some((other) => newer(other, own)))
      let away = false
      line.onmessage = ({ data }) => {
        if (away) return
        if ("left" in data) others.delete(data.id)
        else {
          const met = others.has(data.id)
          others.set(data.id, data)
          if (!met) line.postMessage(own)
        }
        settle()
      }
      take = () => {
        for (const { rev, chosen } of others.values())
          own = { ...own, rev: Math.max(own.rev, rev), chosen: Math.max(own.chosen, chosen + 1) }
        line.postMessage(own)
        settle()
      }
      const left = () => {
        away = true
        others.clear()
        line.postMessage({ id, left: true })
      }
      const arrive = () => {
        away = false
        line.postMessage(own)
        settle()
      }
      page.addEventListener?.("pagehide", left)
      page.addEventListener?.("pageshow", arrive)
      line.postMessage(own)
      let joined = true
      return () => {
        if (!joined) return
        joined = false
        page.removeEventListener?.("pagehide", left)
        page.removeEventListener?.("pageshow", arrive)
        left()
        line.close()
        take = () => {}
        rest(false)
      }
    },
    async whileNewest<Answer>(ask: (signal: AbortSignal) => Promise<Answer>, signal?: AbortSignal): Promise<Answer> {
      for (;;) {
        if (woken !== undefined) await woken
        signal?.throwIfAborted()
        const { signal: mine } = turn
        try {
          return await ask(signal === undefined ? mine : AbortSignal.any([signal, mine]))
        } catch (error) {
          if (!mine.aborted || signal?.aborted) throw error
        }
      }
    },
  }
}
