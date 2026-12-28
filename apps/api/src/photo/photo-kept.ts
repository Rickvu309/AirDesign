import type { Served } from "./photo-service.js"

const mostBytes = 64_000_000
const mostAsked = 8
const mostMissed = 1_000

type Refused = Extract<Served, { readonly ok: false }>

export class KeptAnswers {
  private readonly kept = new Map<string, Uint8Array>()
  private readonly asked = new Map<string, Promise<Served>>()
  private readonly missed = new Map<string, Refused>()
  private bytes = 0

  get(key: string, ask: () => Promise<Served>): Promise<Served> {
    const known = this.kept.get(key)
    if (known !== undefined) {
      this.kept.delete(key)
      this.kept.set(key, known)
      return Promise.resolve({ ok: true, bytes: known })
    }
    const missed = this.missed.get(key)
    if (missed !== undefined) {
      this.missed.delete(key)
      return Promise.resolve(missed)
    }
    const running = this.asked.get(key)
    if (running !== undefined) return running
    if (this.asked.size >= mostAsked) return Promise.resolve({ ok: false, refusal: "busy" })
    return this.start(key, ask)
  }

  has(key: string): boolean {
    return this.kept.has(key) || this.asked.has(key)
  }

  async held(key: string): Promise<Uint8Array | undefined> {
    const served = await this.asked.get(key)
    return served?.ok === true ? served.bytes : this.kept.get(key)
  }

  miss(key: string, refused: Refused): void {
    this.missed.set(key, refused)
    if (this.missed.size > mostMissed) this.missed.delete(this.missed.keys().next().value!)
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
