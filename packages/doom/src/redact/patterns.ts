const start = 0x811c9dc5
const startsEvery = 3
const walkPerLetter = 16

const next = (hash: number, code: number): number => Math.imul(hash ^ code, 0x01000193) >>> 0

export class Patterns {
  readonly #all = new Set<string>()
  readonly #ends = new Set<number>()
  readonly #starts = new Set<number>()
  #longest = 0
  steps = 0

  add(pattern: string): void {
    if (this.#all.has(pattern)) return
    this.#all.add(pattern)
    this.#longest = Math.max(this.#longest, pattern.length)
    let hash = start
    for (let at = 0; at < pattern.length; at += 1) {
      hash = next(hash, pattern.charCodeAt(at))
      if ((at + 1) % startsEvery === 0) this.#starts.add(hash)
    }
    this.#ends.add(hash)
  }

  get size(): number {
    return this.#all.size
  }

  contains(text: string): boolean {
    if (this.#all.has("")) return true
    const walked = this.steps + walkPerLetter * text.length
    for (let from = 0; from < text.length; from += 1) {
      let hash = start
      const last = Math.min(text.length, from + this.#longest)
      for (let to = from; to < last; to += 1) {
        hash = next(hash, text.charCodeAt(to))
        this.steps += 1
        if (this.steps > walked) return this.#searched(text)
        if (this.#ends.has(hash) && this.#all.has(text.slice(from, to + 1))) return true
        if ((to - from + 1) % startsEvery === 0 && !this.#starts.has(hash)) break
      }
    }
    return false
  }

  #searched(text: string): boolean {
    for (const pattern of this.#all) if (text.includes(pattern)) return true
    return false
  }
}
