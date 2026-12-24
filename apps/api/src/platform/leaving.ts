import type { IncomingMessage, ServerResponse } from "node:http"

type Running = { readonly req: IncomingMessage; readonly res: ServerResponse; readonly done: Promise<void> }

function lastAnswer(res: ServerResponse): void {
  if (!res.headersSent) res.setHeader("connection", "close")
}

export class Leaving {
  private readonly left = new AbortController()
  private readonly requests = new Set<Running>()

  get signal(): AbortSignal {
    return this.left.signal
  }

  get running(): number {
    return this.arrived().length
  }

  track(req: IncomingMessage, res: ServerResponse, served: Promise<void>): void {
    const sent = new Promise<void>((resolve) => {
      if (res.closed) resolve()
      else res.once("close", () => resolve())
    })
    const done = Promise.all([served, sent]).then(() => {
      this.requests.delete(running)
    })
    const running = { req, res, done }
    this.requests.add(running)
    if (this.signal.aborted) lastAnswer(res)
  }

  async hold<Answer>(work: (left: AbortSignal) => Promise<Answer>): Promise<Answer> {
    const own = new AbortController()
    const leave = (): void => own.abort()
    if (this.signal.aborted) leave()
    else this.signal.addEventListener("abort", leave)
    try {
      return await work(own.signal)
    } finally {
      this.signal.removeEventListener("abort", leave)
    }
  }

  begin(): void {
    for (const { res } of this.requests) lastAnswer(res)
    this.left.abort()
  }

  async finished(bound: number): Promise<void> {
    let late = false
    let ring = (): void => undefined
    const bell = new Promise<void>((resolve) => {
      ring = resolve
    })
    const timer = setTimeout(() => {
      late = true
      ring()
    }, bound)
    while (!late && this.running > 0) await Promise.race([bell, ...this.arrived().map(({ done }) => done)])
    clearTimeout(timer)
  }

  private arrived(): Running[] {
    return [...this.requests].filter(({ req }) => req.complete)
  }
}
