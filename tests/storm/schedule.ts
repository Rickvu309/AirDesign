import type { Draws } from "./draws.js"

export type Faults = {
  readonly loseRequest: number
  readonly loseAnswer: number
  readonly serverError: number
  readonly cursor: number
  readonly session: number
}

export const faults: Faults = { loseRequest: 8, loseAnswer: 8, serverError: 4, cursor: 3, session: 2 }

type Event = { readonly label: string; readonly run: () => void }

export type Schedule = ReturnType<typeof scheduleOf>

const turn = () => new Promise<void>((resolve) => setImmediate(resolve))

export function scheduleOf(draws: Draws) {
  let events: Event[] = []
  const trace: string[] = []
  const counts: Record<string, number> = {}
  let quiet = false
  let clock = 0
  let work = 0
  return {
    trace,
    counts,
    draw: (choices: number) => draws.draw(choices),
    pending: () => events.length,
    labels: (count: number) => events.slice(0, count).map((event) => event.label),
    now: () => clock,
    work: () => (work += 4),
    quiet: () => quiet,
    hush() {
      quiet = true
    },
    enqueue(label: string, run: () => void) {
      events.push({ label, run })
    },
    fault(percent: number) {
      return !quiet && percent > 0 && draws.draw(100) >= 100 - percent
    },
    count(name: string) {
      counts[name] = (counts[name] ?? 0) + 1
    },
    note(line: string) {
      trace.push(line)
    },
    async deliver(index: number) {
      const [event] = events.splice(index, 1)
      if (event === undefined) return
      trace.push(event.label)
      event.run()
      clock += 1
      await turn()
    },
    async tick() {
      clock += 1
      await turn()
    },
    clear() {
      events = []
    },
  }
}
