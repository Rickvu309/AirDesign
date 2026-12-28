const mostLater = 24
const mostEach = 6
const mostTries = 3
const quiet = 1_000

type Guess = {
  readonly key: string
  readonly by: string
  readonly make: () => Promise<boolean>
  readonly tries?: number
}

export class Ahead {
  private readonly lines = new Map<string, Promise<unknown>>()
  private readonly held = new Map<string, string>()
  private readonly later: Guess[] = []
  private waiting = 0
  private running = false
  private timer: NodeJS.Timeout | undefined
  private readonly quiet: number

  constructor(quietMs = quiet) {
    this.quiet = quietMs
  }

  async first<Answer>(by: string, ask: () => Promise<Answer>): Promise<Answer> {
    this.waiting += 1
    clearTimeout(this.timer)
    const asked = (this.lines.get(by) ?? Promise.resolve()).then(ask)
    const line = asked.catch(() => undefined)
    this.lines.set(by, line)
    try {
      return await asked
    } finally {
      if (this.lines.get(by) === line) this.lines.delete(by)
      this.waiting -= 1
      this.soon()
    }
  }

  after(guess: Guess): void {
    const own = [...this.held.values()].filter((by) => by === guess.by).length
    if (this.held.has(guess.key) || own >= mostEach || this.held.size >= mostLater) return
    this.held.set(guess.key, guess.by)
    this.later.push(guess)
    this.soon()
  }

  private soon(): void {
    clearTimeout(this.timer)
    if (this.running || this.waiting > 0 || this.later.length === 0) return
    this.timer = setTimeout(() => void this.next(), this.quiet)
    this.timer.unref()
  }

  private async next(): Promise<void> {
    const guess = this.later.shift()
    if (guess === undefined) return
    this.running = true
    const made = await guess.make().catch(() => false)
    this.running = false
    const tries = (guess.tries ?? 0) + 1
    if (made || tries >= mostTries) this.held.delete(guess.key)
    else this.later.push({ ...guess, tries })
    this.soon()
  }
}
