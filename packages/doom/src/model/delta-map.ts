const copiedFreely = 2 ** 17
const copiesKept = 4
const gone: unique symbol = Symbol("gone")
type Held<V> = V | typeof gone
type Entry<V> = { readonly stamp: number; value: Held<V>; readonly older: Entry<V> | undefined }
type Log<K, V> = { readonly entries: Map<K, Entry<V>>; tip: number; writes: number }
type Line<K, V extends {} | null> = { copied: number; readonly copies: DeltaMap<K, V>[] }
type Frozen<K, V> = { readonly log: Log<K, V>; readonly stamp: number; readonly since: number }

const fresh = <K, V>(): Log<K, V> => ({ entries: new Map(), tip: 0, writes: 0 })

function seen<V>(entry: Entry<V> | undefined, stamp: number): Entry<V> | undefined {
  while (entry !== undefined && entry.stamp > stamp) entry = entry.older
  return entry
}

class DeltaMap<K, V extends {} | null> implements Map<K, V> {
  #base: ReadonlyMap<K, V>
  #frozen: Frozen<K, V> | undefined
  #log: Log<K, V>
  #stamp: number
  #since: number
  #size: number
  #flat: ReadonlyMap<K, V> | undefined
  readonly #line: Line<K, V>

  constructor(
    base: ReadonlyMap<K, V>,
    frozen: Frozen<K, V> | undefined,
    log: Log<K, V>,
    stamp: number,
    since: number,
    size: number,
    line: Line<K, V> = { copied: 0, copies: [] },
  ) {
    this.#base = base
    this.#frozen = frozen
    this.#log = log
    this.#stamp = stamp
    this.#since = since
    this.#size = size
    this.#line = line
  }

  static over<K, V extends {} | null>(below: ReadonlyMap<K, V>): DeltaMap<K, V> {
    if (!(below instanceof DeltaMap)) return new DeltaMap(below, undefined, fresh(), 0, 0, below.size)
    const line = below.#line
    if (below.#flat !== undefined && line.copied < copiedFreely)
      return new DeltaMap(below.#flat, undefined, fresh(), 0, 0, below.#size, line)
    if (below.#stale()) below.#privatize()
    const log = below.#log
    if (below.#stamp !== log.tip)
      return new DeltaMap(below.#base, below.#frozen, log, below.#stamp, below.#since, below.#size, line)
    if (below.#crowded())
      return new DeltaMap(below.#flat ?? below.#merged(), undefined, fresh(), 0, 0, below.#size, line)
    log.tip += 1
    return new DeltaMap(below.#base, below.#frozen, log, log.tip, log.writes, below.#size, line)
  }

  get size(): number {
    return this.#size
  }

  get [Symbol.toStringTag](): string {
    return "Map"
  }

  has(key: K): boolean {
    if (this.#flat !== undefined) return this.#flat.has(key)
    const head = this.#log.entries.get(key)
    if (head === undefined) {
      if (this.#frozen === undefined) return this.#base.has(key)
    } else if (head.stamp <= this.#stamp) return head.value !== gone
    const held = this.#held(key, head)
    if (held !== undefined) return held.value !== gone
    return this.#base.has(key)
  }

  get(key: K): V | undefined {
    if (this.#flat !== undefined) return this.#flat.get(key)
    const head = this.#log.entries.get(key)
    if (head === undefined) {
      if (this.#frozen === undefined) return this.#base.get(key)
    } else if (head.stamp <= this.#stamp) return head.value === gone ? undefined : head.value
    const held = this.#held(key, head)
    if (held !== undefined) return held.value === gone ? undefined : held.value
    return this.#base.get(key)
  }

  set(key: K, value: V): this {
    this.#own()
    this.#flat = undefined
    const log = this.#log
    const head = log.entries.get(key)
    const held = head ?? this.#frozenHeld(key)
    if (held?.value === gone) {
      const flat = this.#merged()
      flat.set(key, value)
      this.#rebase(flat)
      this.#size += 1
      return this
    }
    if (held === undefined && !this.#base.has(key)) this.#size += 1
    if (head?.stamp === this.#stamp) head.value = value
    else {
      log.entries.set(key, { stamp: this.#stamp, value, older: head })
      log.writes += 1
      this.#since += 1
    }
    return this
  }

  delete(key: K): boolean {
    if (!this.has(key)) return false
    this.#own()
    this.#flat = undefined
    const log = this.#log
    const head = log.entries.get(key)
    if (head?.stamp !== this.#stamp) {
      log.entries.set(key, { stamp: this.#stamp, value: gone, older: head })
      log.writes += 1
      this.#since += 1
    } else if (head.older === undefined && this.#frozenHeld(key) === undefined && !this.#base.has(key))
      log.entries.delete(key)
    else head.value = gone
    this.#size -= 1
    return true
  }

  clear(): void {
    this.#rebase(new Map())
    this.#size = 0
  }

  entries(): MapIterator<[K, V]> {
    return this.#flattened().entries()
  }

  keys(): MapIterator<K> {
    return this.#flattened().keys()
  }

  values(): MapIterator<V> {
    return this.#flattened().values()
  }

  [Symbol.iterator](): MapIterator<[K, V]> {
    return this.#flattened().entries()
  }

  forEach(each: (value: V, key: K, map: Map<K, V>) => void, self?: unknown): void {
    this.#flattened().forEach((value, key) => each.call(self, value, key, this))
  }

  #held(key: K, head: Entry<V> | undefined): Entry<V> | undefined {
    if (head !== undefined && head.stamp > this.#stamp && this.#stale()) {
      this.#privatize()
      return this.#log.entries.get(key)
    }
    return seen(head, this.#stamp) ?? this.#frozenHeld(key)
  }

  #frozenHeld(key: K): Entry<V> | undefined {
    const frozen = this.#frozen
    if (frozen === undefined) return undefined
    const head = frozen.log.entries.get(key)
    if (head !== undefined && head.stamp > frozen.stamp && this.#stale()) {
      this.#privatize()
      return this.#log.entries.get(key)
    }
    return seen(head, frozen.stamp)
  }

  #stale(): boolean {
    const log = this.#log
    const frozen = this.#frozen
    return (
      log.writes - this.#since > log.entries.size + 64 ||
      (frozen !== undefined && frozen.log.writes - frozen.since > frozen.log.entries.size + 64)
    )
  }

  #privatize(): void {
    const entries = new Map<K, Entry<V>>()
    if (this.#frozen !== undefined) carry(entries, this.#frozen.log, this.#frozen.stamp)
    carry(entries, this.#log, this.#stamp)
    this.#frozen = undefined
    this.#log = { entries, tip: 0, writes: entries.size }
    this.#stamp = 0
    this.#since = entries.size
  }

  #crowded(): boolean {
    const { entries, writes } = this.#log
    const spread = this.#frozen === undefined && this.#flat === undefined ? entries.size : writes
    return spread * spread > 4 * this.#base.size || writes > this.#base.size + 64
  }

  #rebase(base: ReadonlyMap<K, V>): void {
    this.#base = base
    this.#frozen = undefined
    this.#log = fresh()
    this.#stamp = 0
    this.#since = 0
    this.#flat = undefined
  }

  #own(): void {
    if (this.#stale()) this.#privatize()
    if (this.#stamp === this.#log.tip) return
    if (this.#frozen === undefined) {
      this.#frozen = { log: this.#log, stamp: this.#stamp, since: this.#since }
      this.#log = fresh()
      this.#stamp = 0
      this.#since = 0
      return
    }
    const entries = new Map<K, Entry<V>>()
    carry(entries, this.#log, this.#stamp)
    this.#log = { entries, tip: 0, writes: entries.size }
    this.#stamp = 0
    this.#since = entries.size
  }

  #flattened(): ReadonlyMap<K, V> {
    if (this.#log.entries.size === 0 && this.#frozen === undefined) return this.#base
    if (this.#flat !== undefined) return this.#flat
    const line = this.#line
    line.copied += this.#size
    if (line.copied >= copiedFreely) {
      if (line.copies.length === copiesKept) line.copies.shift()!.#flat = undefined
      line.copies.push(this)
    }
    this.#flat = this.#merged()
    return this.#flat
  }

  #merged(): Map<K, V> {
    const flat = new Map(this.#base)
    if (this.#frozen !== undefined) fold(flat, this.#frozen.log, this.#frozen.stamp)
    fold(flat, this.#log, this.#stamp)
    return flat
  }
}

function carry<K, V>(entries: Map<K, Entry<V>>, log: Log<K, V>, stamp: number): void {
  for (const [key, entry] of log.entries) {
    const held = seen(entry, stamp)
    if (held !== undefined) entries.set(key, { stamp: 0, value: held.value, older: undefined })
  }
}

function fold<K, V>(flat: Map<K, V>, log: Log<K, V>, stamp: number): void {
  for (const [key, entry] of log.entries) {
    const held = seen(entry, stamp)
    if (held === undefined) continue
    if (held.value === gone) flat.delete(key)
    else flat.set(key, held.value)
  }
}

export const deltaOver = <K, V extends {} | null>(below: ReadonlyMap<K, V>): Map<K, V> => DeltaMap.over(below)
