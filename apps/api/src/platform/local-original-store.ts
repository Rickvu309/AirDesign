import {
  originalHeaders,
  originalLifetime,
  savedAs,
  savedAsFile,
  type OriginalStore,
  type OriginalUpload,
  type SignedOriginal,
} from "./original-store.js"

type Answered = Readonly<Record<string, string>>

type Permit = {
  readonly key: string
  readonly method: "PUT" | "GET"
  readonly until: number
  readonly headers: Answered
}

const answerNames = ["content-type", "content-disposition"] as const

const answerOf = (headers: Readonly<Record<string, string | undefined>>): Answered =>
  Object.fromEntries(answerNames.flatMap((name) => (headers[name] === undefined ? [] : [[name, headers[name]]])))

export class LocalOriginalStore implements OriginalStore {
  readonly objects = new Map<string, Uint8Array>()
  readonly kept = new Map<string, Answered>()
  private readonly permits = new Map<string, Permit>()
  private next = 0

  private readonly now: () => number
  private readonly base: string

  constructor(now: () => number = Date.now, base = "https://original.test") {
    this.now = now
    this.base = base
  }

  private signed(key: string, method: "PUT" | "GET", headers: Answered): OriginalUpload {
    const until = this.now() + originalLifetime
    const answer = new URLSearchParams(
      method === "GET"
        ? Object.fromEntries(Object.entries(headers).map(([name, value]) => [`response-${name}`, value]))
        : {},
    ).toString()
    const url = `${this.base}/${String(++this.next)}${answer === "" ? "" : `?${answer}`}`
    this.permits.set(url, { key, method, until, headers })
    return { url, headers: method === "PUT" ? headers : {}, expires: new Date(until).toISOString() }
  }

  async read(key: string): Promise<Uint8Array | undefined> {
    return this.objects.get(key)?.slice()
  }

  async part(key: string, at: number, bytes: number): Promise<Uint8Array> {
    const held = this.objects.get(key)
    if (held === undefined) throw new Error("storage")
    return held.slice(at, at + bytes)
  }

  async write(key: string, bytes: Uint8Array): Promise<boolean> {
    if (this.objects.has(key)) return false
    this.objects.set(key, bytes.slice())
    this.kept.set(key, savedAsFile)
    return true
  }

  async copy(from: string, to: string): Promise<boolean> {
    const bytes = this.objects.get(from)
    if (bytes === undefined) return false
    if (!this.objects.has(to)) {
      this.objects.set(to, bytes.slice())
      this.kept.set(to, this.kept.get(from) ?? {})
    }
    return true
  }

  async upload(key: string, bytes: number): Promise<OriginalUpload> {
    return this.signed(key, "PUT", originalHeaders(bytes))
  }

  async download(key: string, name?: string): Promise<SignedOriginal> {
    if (this.objects.has(key)) this.kept.set(key, savedAsFile)
    const { url, expires } = this.signed(key, "GET", savedAs(name))
    return { url, expires }
  }

  private permit(url: string, method: "PUT" | "GET"): Permit {
    const permit = this.permits.get(url)
    if (permit === undefined || permit.method !== method || this.now() >= permit.until) throw new Error("expired")
    return permit
  }

  put(url: string, bytes: Uint8Array, headers: Readonly<Record<string, string>>): void {
    const permit = this.permit(url, "PUT")
    if (Object.entries(permit.headers).some(([name, value]) => headers[name] !== value)) throw new Error("headers")
    if (bytes.byteLength !== Number(permit.headers["content-length"])) throw new Error("size")
    if (this.objects.has(permit.key)) throw new Error("present")
    this.objects.set(permit.key, bytes.slice())
    this.kept.set(permit.key, answerOf(headers))
  }

  served(url: string): { readonly bytes: Uint8Array; readonly headers: Answered } {
    const permit = this.permit(url, "GET")
    const bytes = this.objects.get(permit.key)
    if (bytes === undefined) throw new Error("missing")
    return { bytes: bytes.slice(), headers: { ...this.kept.get(permit.key), ...permit.headers } }
  }

  get(url: string): Uint8Array {
    return this.served(url).bytes
  }

  async size(key: string): Promise<number | undefined> {
    return this.objects.get(key)?.byteLength
  }

  async delete(key: string): Promise<void> {
    this.objects.delete(key)
    this.kept.delete(key)
  }
}
