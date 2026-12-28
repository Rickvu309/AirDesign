import { filmCardSide } from "./film-card-size.js"
import type { Halt, Made } from "./picture-wire.js"

export { filmCardSize } from "./film-card-size.js"

export const cardLook = { side: filmCardSide, bytes: 400_000 } as const

export type HeldCard = Uint8Array | "busy" | undefined

type Held = { readonly made: Promise<HeldCard>; readonly until: number; readonly failed: boolean }

const most = 64
const keep = { lost: 5_000, missing: 60_000, never: 600_000 } as const

function judged(drawn: Made | Halt): { readonly card: HeldCard; readonly lasts: number } {
  if (drawn === "busy") return { card: "busy", lasts: 0 }
  if (drawn === "lost") return { card: undefined, lasts: keep.lost }
  if ("card" in drawn) return { card: Buffer.from(drawn.card, "base64"), lasts: Infinity }
  const passes = "failure" in drawn && (drawn.failure === "fonts" || drawn.failure === "missing")
  return { card: undefined, lasts: passes ? keep.missing : keep.never }
}

export class FilmCards {
  private readonly held = new Map<string, Held>()
  private readonly now: () => number

  constructor(now: () => number = Date.now) {
    this.now = now
  }

  card(key: string, draw: () => Promise<Made | Halt>): Promise<HeldCard> {
    const was = this.held.get(key)
    this.held.delete(key)
    if (was !== undefined && was.until > this.now()) {
      this.held.set(key, was)
      return was.made
    }
    const made = draw()
      .catch(() => "lost" as const)
      .then((drawn) => {
        const { card, lasts } = judged(drawn)
        if (this.held.get(key)?.made === made)
          this.held.set(key, { made, until: this.now() + lasts, failed: card === undefined })
        return card
      })
    this.held.set(key, { made, until: Infinity, failed: false })
    const [oldest] = this.held.keys()
    if (this.held.size > most && oldest !== undefined) this.held.delete(oldest)
    return made
  }

  failed(key: string): boolean {
    const held = this.held.get(key)
    return held !== undefined && held.failed && held.until > this.now()
  }
}
