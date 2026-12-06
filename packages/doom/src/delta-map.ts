const gone: unique symbol = Symbol("gone")
type Held<V> = V | typeof gone

class DeltaMap<K, V extends {} | null> implements Map<K, V> {
  #base: ReadonlyMap<K, V>
  #delta: Map<K, Held<V>>
  #size: number
  #flat: ReadonlyMap<K, V> | undefined

  constructor(base: ReadonlyMap<K, V>, delta: Map<K, Held<V>>, size: number) {
    this.#base = base
    this.#delta = delta
    this.#size = size
  }

  static over<K, V extends {} | null>(below: ReadonlyMap<K, V>): DeltaMap<K, V> {
    if (!(below instanceof DeltaMap)) return new DeltaMap(below, new Map(), below.size)
    const delta = below.#delta
    if (below.#flat !== undefined || delta.size * delta.size > 4 * below.#base.size)
      return new DeltaMap(below.#flattened(), new Map(), below.#size)
    return new DeltaMap(below.#base, new Map(delta), below.#size)
  }

  get size(): number {
    return this.#size
  }

  get [Symbol.toStringTag](): string {
    return "Map"
  }

  has(key: K): boolean {
    const held = this.#delta.get(key)
    if (held !== undefined) return held !== gone
    return this.#base.has(key)
  }

  get(key: K): V | undefined {
    const held = this.#delta.get(key)
    if (held !== undefined) return held === gone ? undefined : held
    return this.#base.get(key)
  }

  set(key: K, value: V): this {
    this.#flat = undefined
    const held = this.#delta.get(key)
    if (held === gone) {
      const flat = this.#merged()
      flat.set(key, value)
      this.#base = flat
      this.#delta = new Map()
      this.#size += 1
      return this
    }
    if (held === undefined && !this.#base.has(key)) this.#size += 1
    this.#delta.set(key, value)
    return this
  }

  delete(key: K): boolean {
    const held = this.#delta.get(key)
    if (held === gone || (held === undefined && !this.#base.has(key))) return false
    this.#flat = undefined
    if (this.#base.has(key)) this.#delta.set(key, gone)
    else this.#delta.delete(key)
    this.#size -= 1
    return true
  }

  clear(): void {
    this.#base = new Map()
    this.#delta = new Map()
    this.#flat = undefined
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

  #flattened(): ReadonlyMap<K, V> {
    if (this.#delta.size === 0) return this.#base
    this.#flat ??= this.#merged()
    return this.#flat
  }

  #merged(): Map<K, V> {
    const flat = new Map(this.#base)
    for (const [key, held] of this.#delta) {
      if (held === gone) flat.delete(key)
      else flat.set(key, held)
    }
    return flat
  }
}

export const deltaOver = <K, V extends {} | null>(below: ReadonlyMap<K, V>): Map<K, V> => DeltaMap.over(below)
