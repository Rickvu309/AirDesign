import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import { FolderOriginalStore } from "./folder-original-store.js"
import { originalLifetime } from "./original-store.js"

const origin = "http://localhost:3000"
const key = "media/0f/deck-1/abc"
const folders: string[] = []

function folder(): string {
  const made = mkdtempSync(path.join(tmpdir(), "folder-store-"))
  folders.push(made)
  return made
}

afterEach(() => {
  for (const each of folders.splice(0)) rmSync(each, { recursive: true, force: true })
})

const bytes = (text: string) => new TextEncoder().encode(text)
const text = (value: Uint8Array | undefined) => (value === undefined ? undefined : new TextDecoder().decode(value))

function queryOf(url: string): URLSearchParams {
  return new URL(url).searchParams
}

describe("FolderOriginalStore", () => {
  it("keeps bytes on disk, writes each key once and copies, sizes and deletes them", async () => {
    const root = folder()
    const store = new FolderOriginalStore(root, origin)
    await store.write(key, bytes("first"))
    await store.write(key, bytes("second"))
    expect(text(await store.read(key))).toBe("first")
    expect(await store.size(key)).toBe(5)
    expect(await new FolderOriginalStore(root, origin).read(key)).toEqual(bytes("first"))
    expect(await store.copy(key, "templates/t/one")).toBe(true)
    expect(text(await store.read("templates/t/one"))).toBe("first")
    await store.write("templates/t/three", bytes("wrong"))
    expect(await store.copy(key, "templates/t/three")).toBe(true)
    expect(text(await store.read("templates/t/three"))).toBe("first")
    expect(await store.copy("media/absent", "templates/t/two")).toBe(false)
    await store.delete(key)
    expect(await store.read(key)).toBeUndefined()
    expect(await store.size(key)).toBeUndefined()
    expect(readdirSync(path.join(root, "media/0f/deck-1"))).toEqual([])
  })

  it("keeps font file names with brackets and commas", async () => {
    const store = new FolderOriginalStore(folder(), origin)
    await store.write("fonts/abc/ofl/inter/Inter[opsz,wght].ttf", bytes("font"))
    expect(text(await store.read("fonts/abc/ofl/inter/Inter[opsz,wght].ttf"))).toBe("font")
  })

  it("keeps keys that differ only in case apart, on a disk that folds case too", async () => {
    const root = folder()
    const store = new FolderOriginalStore(root, origin)
    await store.write("media/0f/abc/s", bytes("kept"))
    await store.write("media/0f/ABC/s", bytes("other"))
    await store.delete("media/0f/ABC/s")
    expect(text(await store.read("media/0f/abc/s"))).toBe("kept")
    await store.write("media/0f/a_b/s", bytes("underscored"))
    await store.write("media/0f/aB/s", bytes("capital"))
    await store.delete("media/0f/aB/s")
    expect(text(await store.read("media/0f/a_b/s"))).toBe("underscored")
    await store.write("fonts/abc/ofl/inter/Inter[opsz,wght].ttf", bytes("font"))
    const names = readdirSync(root, { recursive: true, encoding: "utf8" })
    expect(names.filter((name) => name !== name.toLowerCase())).toEqual([])
    expect(new Set(names.map((name) => name.toLowerCase())).size).toBe(names.length)
  })

  it("refuses a key that could leave its folder", async () => {
    const root = folder()
    const store = new FolderOriginalStore(path.join(root, "files"), origin)
    writeFileSync(path.join(root, "secret"), "kept")
    for (const bad of ["../secret", "media/../../secret", "/etc/passwd", "media//x", ".hidden/x", "media/..", ""]) {
      await expect(store.read(bad)).rejects.toThrow("key")
      await expect(store.write(bad, bytes("x"))).rejects.toThrow("key")
      await expect(store.upload(bad, 1)).rejects.toThrow("key")
    }
    expect(existsSync(path.join(root, "files"))).toBe(false)
  })

  it("accepts only its own unchanged, unexpired address for the method it was made for", async () => {
    let now = 1_000_000
    const store = new FolderOriginalStore(folder(), origin, () => now)
    const upload = await store.upload(key, 5)
    const download = await store.download(key)
    expect(upload.url.startsWith(`${origin}/files?`)).toBe(true)
    expect(store.permit(queryOf(upload.url), "PUT")).toEqual({ key, bytes: 5 })
    expect(store.permit(queryOf(download.url), "GET")).toEqual({ key, bytes: undefined })
    expect(store.permit(queryOf(upload.url), "GET")).toBeUndefined()
    expect(store.permit(queryOf(download.url), "PUT")).toBeUndefined()
    expect(store.permit(queryOf(download.url), "DELETE")).toBeUndefined()
    for (const [name, value] of [
      ["key", "media/0f/deck-2/abc"],
      ["key", "../media/0f/deck-1/abc"],
      ["bytes", "6"],
      ["until", String(now + originalLifetime * 10)],
      ["sign", "0".repeat(64)],
      ["method", "GET"],
    ] as const) {
      const changed = queryOf(upload.url)
      changed.set(name, value)
      expect(store.permit(changed, "PUT")).toBeUndefined()
    }
    const other = new FolderOriginalStore(folder(), origin, () => now)
    expect(other.permit(queryOf(download.url), "GET")).toBeUndefined()
    now += originalLifetime
    expect(store.permit(queryOf(download.url), "GET")).toBeUndefined()
  })
})
