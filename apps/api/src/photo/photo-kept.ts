import type { Served } from "./photo-service.js"

const mostBytes = 64_000_000

export class KeptAnswers {
  private readonly kept = new Map<string, Uint8Array>()
  private readonly asked = new Map<string, Promise<Served>>()
  private bytes = 0

  get(key: string, ask: () => Promise<Served>): Promise<Served> {
    const known = this.kept.get(key)
    if (known !== undefined) {
      this.kept.delete(key)
      this.kept.set(key, known)
      return Promise.resolve({ ok: true, bytes: known })
    }
    const running = this.asked.get(key) ?? this.start(key, ask)
    return running
  }

  private start(key: string, ask: () => Promise<Served>): Promise<Served> {
    const running = ask()
      .catch((): Served => ({ ok: false, refusal: "service" }))
      .then((served) => {
        this.asked.delete(key)
        if (served.ok) this.keep(key, served.bytes)
        return served
      })
    this.asked.set(key, running)
    return running
  }

  private keep(key: string, bytes: Uint8Array): void {
    this.kept.set(key, bytes)
    this.bytes += bytes.byteLength
    for (const [oldest, held] of this.kept) {
      if (this.bytes <= mostBytes || oldest === key) break
      this.kept.delete(oldest)
      this.bytes -= held.byteLength
    }
  }
}
