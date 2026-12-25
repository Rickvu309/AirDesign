import { createHmac, randomBytes, timingSafeEqual } from "node:crypto"
import { createReadStream } from "node:fs"
import { copyFile, link, mkdir, open, readFile, rename, rm, stat, unlink, writeFile } from "node:fs/promises"
import path from "node:path"
import type { Readable } from "node:stream"

import {
  originalHeaders,
  originalLifetime,
  type OriginalStore,
  type OriginalUpload,
  type SignedOriginal,
} from "./original-store.js"

export const filesPath = "/files"

const segment = /^[A-Za-z0-9][A-Za-z0-9._,[\]-]*$/

type Method = "GET" | "PUT"

export type FilePermit = { readonly key: string; readonly bytes: number | undefined; readonly name?: string }

const missing = (error: unknown) =>
  typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT"

const present = (error: unknown) =>
  typeof error === "object" && error !== null && "code" in error && error.code === "EEXIST"

export class FolderOriginalStore implements OriginalStore {
  private readonly folder: string
  private readonly origin: string
  private readonly now: () => number
  private readonly secret: Buffer

  constructor(folder: string, origin: string, now: () => number = Date.now, secret: Buffer = randomBytes(32)) {
    this.folder = path.resolve(folder)
    this.origin = origin
    this.now = now
    this.secret = secret
  }

  private file(key: string): string {
    const parts = key.split("/")
    if (parts.length === 0 || !parts.every((part) => segment.test(part))) throw new Error("key")
    return path.join(
      this.folder,
      ...parts.map((part) => part.replace(/[A-Z_]/g, (letter) => `_${letter === "_" ? "_" : letter.toLowerCase()}`)),
    )
  }

  private signature(method: Method, key: string, bytes: string, until: string, name: string): Buffer {
    return createHmac("sha256", this.secret).update(`${method}\n${key}\n${bytes}\n${until}\n${name}`).digest()
  }

  private signed(method: Method, key: string, bytes: number | undefined, name = ""): SignedOriginal {
    this.file(key)
    const until = this.now() + originalLifetime
    const size = bytes === undefined ? "" : String(bytes)
    const url = new URL(filesPath, this.origin)
    url.searchParams.set("key", key)
    url.searchParams.set("method", method)
    if (bytes !== undefined) url.searchParams.set("bytes", size)
    if (name !== "") url.searchParams.set("name", name)
    url.searchParams.set("until", String(until))
    url.searchParams.set("sign", this.signature(method, key, size, String(until), name).toString("hex"))
    return { url: url.href, expires: new Date(until).toISOString() }
  }

  permit(query: URLSearchParams, method: string): FilePermit | undefined {
    const key = query.get("key") ?? ""
    const bytes = query.get("bytes") ?? ""
    const until = query.get("until") ?? ""
    const name = query.get("name") ?? ""
    const sign = query.get("sign") ?? ""
    if ((method !== "GET" && method !== "PUT") || query.get("method") !== method) return undefined
    if (!/^[0-9]{1,16}$/.test(until) || this.now() >= Number(until)) return undefined
    if (method === "PUT" ? !/^[0-9]{1,12}$/.test(bytes) : query.has("bytes")) return undefined
    if (!/^[0-9a-f]{64}$/.test(sign)) return undefined
    if (!key.split("/").every((part) => segment.test(part))) return undefined
    if (!timingSafeEqual(Buffer.from(sign, "hex"), this.signature(method, key, bytes, until, name))) return undefined
    return { key, bytes: method === "PUT" ? Number(bytes) : undefined, ...(name === "" ? {} : { name }) }
  }

  async read(key: string): Promise<Uint8Array | undefined> {
    try {
      return new Uint8Array(await readFile(this.file(key)))
    } catch (error) {
      if (missing(error)) return undefined
      throw error
    }
  }

  async part(key: string, at: number, bytes: number): Promise<Uint8Array> {
    const file = await open(this.file(key))
    try {
      const { buffer, bytesRead } = await file.read(new Uint8Array(bytes), 0, bytes, at)
      return buffer.subarray(0, bytesRead)
    } finally {
      await file.close()
    }
  }

  stream(key: string, from: number, to: number): Readable {
    return createReadStream(this.file(key), { start: from, end: to })
  }

  async create(key: string, bytes: Uint8Array | Readable): Promise<boolean> {
    return this.place(key, (partial) => writeFile(partial, bytes))
  }

  private async place(key: string, fill: (partial: string) => Promise<void>, put = link): Promise<boolean> {
    const file = this.file(key)
    await mkdir(path.dirname(file), { recursive: true })
    const partial = `${file}.${randomBytes(8).toString("hex")}.partial`
    try {
      await fill(partial)
      await put(partial, file)
      return true
    } catch (error) {
      if (present(error)) return false
      throw error
    } finally {
      await unlink(partial).catch(() => undefined)
    }
  }

  async write(key: string, bytes: Uint8Array): Promise<boolean> {
    return this.create(key, bytes)
  }

  async copy(from: string, to: string): Promise<boolean> {
    try {
      await this.place(to, (partial) => copyFile(this.file(from), partial), rename)
      return true
    } catch (error) {
      if (missing(error)) return false
      throw error
    }
  }

  async upload(key: string, bytes: number): Promise<OriginalUpload> {
    return { ...this.signed("PUT", key, bytes), headers: originalHeaders(bytes) }
  }

  async download(key: string, name?: string): Promise<SignedOriginal> {
    return this.signed("GET", key, undefined, name)
  }

  async size(key: string): Promise<number | undefined> {
    try {
      return (await stat(this.file(key))).size
    } catch (error) {
      if (missing(error)) return undefined
      throw error
    }
  }

  async delete(key: string): Promise<void> {
    await rm(this.file(key), { force: true })
  }
}
