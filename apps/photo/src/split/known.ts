import { hash } from "node:crypto"

export const mark = (pixels: Uint8Array | Uint8ClampedArray | Float32Array): string =>
  hash("sha256", new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength), "base64")

export class Known<Owner extends object, Value> {
  private readonly held = new WeakMap<Owner, Map<string, Value>>()
  private readonly most: number

  constructor(most: number) {
    this.most = most
  }

  private of(owner: Owner): Map<string, Value> {
    let own = this.held.get(owner)
    if (own === undefined) this.held.set(owner, (own = new Map()))
    return own
  }

  get(owner: Owner, key: string): Value | undefined {
    return this.held.get(owner)?.get(key)
  }

  keep(owner: Owner, key: string, value: Value): Value {
    const own = this.of(owner)
    own.set(key, value)
    if (own.size > this.most) own.delete(own.keys().next().value!)
    return value
  }
}
