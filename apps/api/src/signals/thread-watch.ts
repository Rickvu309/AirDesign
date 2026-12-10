import { monitorEventLoopDelay } from "node:perf_hooks"

export type ThreadMinute = {
  readonly worst_ms: number
  readonly p50_ms: number
  readonly p99_ms: number
  readonly held: number
}

export type ThreadHold = {
  readonly held_ms: number
  readonly route: string
  readonly tool: string
  readonly running: number
}

export type Work = {
  readonly named: (tool: string) => void
  readonly done: () => void
}

export type ThreadWatch = {
  readonly begin: (route: string) => Work
  readonly stop: () => void
}

type Item = { readonly route: string; tool: string; readonly at: number }

type Options = {
  readonly now: () => number
  readonly minute: (numbers: ThreadMinute) => void
  readonly held: (hold: ThreadHold) => void
  readonly every?: number
  readonly tick?: number
  readonly bound?: number
}

export const threadBound = 2_000

const milliseconds = (nanoseconds: number) => Math.round(nanoseconds / 1e6)

export function watchThread({
  now,
  minute,
  held,
  every = 60_000,
  tick = 250,
  bound = threadBound,
}: Options): ThreadWatch {
  const delay = monitorEventLoopDelay({ resolution: 20 })
  delay.enable()
  const running = new Set<Item>()
  let ended: Item[] = []
  let due = now() + tick
  let holds = 0

  const look = setInterval(() => {
    const at = now()
    const late = at - due
    if (late >= bound) {
      holds += 1
      const before = [...running, ...ended].filter((item) => item.at < due)
      const blamed = before.reduce<Item | undefined>(
        (latest, item) => (latest === undefined || item.at > latest.at ? item : latest),
        undefined,
      )
      held({
        held_ms: Math.round(late),
        route: blamed?.route ?? "none",
        tool: blamed?.tool ?? "none",
        running: before.length,
      })
    }
    ended = []
    due = at + tick
  }, tick)
  look.unref()

  const report = setInterval(() => {
    minute({
      worst_ms: milliseconds(delay.max),
      p50_ms: milliseconds(delay.percentile(50)),
      p99_ms: milliseconds(delay.percentile(99)),
      held: holds,
    })
    delay.reset()
    holds = 0
  }, every)
  report.unref()

  return {
    begin: (route) => {
      const item: Item = { route, tool: "none", at: now() }
      running.add(item)
      return {
        named: (tool) => {
          item.tool = tool
        },
        done: () => {
          if (running.delete(item)) ended.push(item)
        },
      }
    },
    stop: () => {
      clearInterval(look)
      clearInterval(report)
      delay.disable()
    },
  }
}
