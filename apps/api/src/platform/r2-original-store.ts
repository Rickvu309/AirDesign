import { AwsClient } from "aws4fetch"

import {
  originalHeaders,
  originalLifetime,
  savedAs,
  savedAsFile,
  type OriginalStore,
  type OriginalUpload,
  type SignedOriginal,
} from "./original-store.js"

export type R2Settings = {
  readonly accountId: string
  readonly accessKeyId: string
  readonly secretAccessKey: string
  readonly bucket: string
}

export class R2OriginalStore implements OriginalStore {
  private readonly signer: AwsClient
  private readonly settings: R2Settings
  private readonly now: () => number

  constructor(settings: R2Settings, now: () => number = Date.now) {
    this.settings = settings
    this.now = now
    this.signer = new AwsClient({ ...settings, service: "s3", region: "auto", retries: 0 })
  }

  private address(key: string): string {
    return `https://${this.settings.accountId}.r2.cloudflarestorage.com/${encodeURIComponent(this.settings.bucket)}/${key.split("/").map(encodeURIComponent).join("/")}`
  }

  private async signed(
    key: string,
    method: string,
    headers: Readonly<Record<string, string>>,
    name?: string,
  ): Promise<SignedOriginal> {
    const now = this.now()
    const url = new URL(this.address(key))
    if (method === "GET")
      for (const [header, value] of Object.entries(savedAs(name))) url.searchParams.set(`response-${header}`, value)
    url.searchParams.set("X-Amz-Expires", String(originalLifetime / 1000))
    const request = await this.signer.sign(url, {
      method,
      headers,
      aws: { signQuery: true, allHeaders: true, datetime: new Date(now).toISOString().replace(/[:-]|\.\d{3}/g, "") },
    })
    return { url: request.url.replaceAll("+", "%20"), expires: new Date(now + originalLifetime).toISOString() }
  }

  async read(key: string): Promise<Uint8Array | undefined> {
    const response = await this.signer.fetch(this.address(key), { signal: AbortSignal.timeout(30_000) })
    if (response.status === 404) return undefined
    if (!response.ok) throw new Error("storage")
    return new Uint8Array(await response.arrayBuffer())
  }

  async part(key: string, at: number, bytes: number): Promise<Uint8Array> {
    const response = await this.signer.fetch(this.address(key), {
      headers: { range: `bytes=${String(at)}-${String(at + bytes - 1)}` },
      signal: AbortSignal.timeout(30_000),
    })
    if (response.status !== 206) {
      await response.body?.cancel()
      throw new Error("storage")
    }
    return new Uint8Array(await response.arrayBuffer())
  }

  async write(key: string, bytes: Uint8Array): Promise<boolean> {
    const response = await this.signer.fetch(this.address(key), {
      method: "PUT",
      headers: { ...originalHeaders(bytes.length), "content-type": savedAsFile["content-type"] },
      body: Buffer.from(bytes),
      signal: AbortSignal.timeout(30_000),
    })
    if (response.status === 412) return false
    if (!response.ok) throw new Error("storage")
    return true
  }

  async copy(from: string, to: string): Promise<boolean> {
    const source = new URL(this.address(from)).pathname
    const response = await this.signer.fetch(this.address(to), {
      method: "PUT",
      headers: { "x-amz-copy-source": source },
      signal: AbortSignal.timeout(30_000),
    })
    if (response.status === 404) return false
    if (!response.ok) throw new Error("storage")
    return true
  }

  async upload(key: string, bytes: number): Promise<OriginalUpload> {
    const headers = originalHeaders(bytes)
    return { ...(await this.signed(key, "PUT", headers)), headers }
  }

  private async savedAsFile(key: string): Promise<void> {
    const head = await this.signer.fetch(this.address(key), { method: "HEAD", signal: AbortSignal.timeout(10_000) })
    if (!head.ok) return
    const kept = Object.entries(savedAsFile).every(([name, value]) => head.headers.get(name) === value)
    if (kept) return
    const response = await this.signer.fetch(this.address(key), {
      method: "PUT",
      headers: {
        "x-amz-copy-source": new URL(this.address(key)).pathname,
        "x-amz-metadata-directive": "REPLACE",
        ...savedAsFile,
      },
      signal: AbortSignal.timeout(10_000),
    })
    await response.body?.cancel()
  }

  async download(key: string, name?: string): Promise<SignedOriginal> {
    await this.savedAsFile(key).catch(() => undefined)
    return this.signed(key, "GET", {}, name)
  }

  async size(key: string): Promise<number | undefined> {
    const response = await this.signer.fetch(this.address(key), { method: "HEAD", signal: AbortSignal.timeout(10_000) })
    if (response.status === 404) return undefined
    if (!response.ok) throw new Error("storage")
    const length = response.headers.get("content-length")
    if (length === null || !/^\d+$/.test(length)) throw new Error("storage")
    const bytes = Number(length)
    if (!Number.isSafeInteger(bytes)) throw new Error("storage")
    return bytes
  }

  async delete(key: string): Promise<void> {
    const response = await this.signer.fetch(this.address(key), {
      method: "DELETE",
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok && response.status !== 404) throw new Error("storage")
  }
}
