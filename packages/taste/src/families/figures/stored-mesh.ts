import { counts } from "../../tree/index.js"
import { refuse } from "./mesh-math.js"

const storedMeshFacts = counts({ keptBytes: 67_108_864, shown: 8 })

const digest = /^[0-9a-f]{64}$/

const shelf = new Map<string, Uint8Array>()
let held = 0

export function keepStoredMesh(sha256: string, bytes: Uint8Array): void {
  if (!digest.test(sha256) || shelf.has(sha256) || bytes.byteLength > storedMeshFacts.keptBytes) return
  shelf.set(sha256, bytes)
  held += bytes.byteLength
  for (const [oldest, kept] of shelf) {
    if (held <= storedMeshFacts.keptBytes) break
    shelf.delete(oldest)
    held -= kept.byteLength
  }
}

export function storedMeshOf(stored: unknown): Uint8Array | undefined {
  if (typeof stored !== "string" || !digest.test(stored))
    refuse("a mesh's stored names a stored model by its 64-letter sha256 digest")
  return shelf.get(stored as string)
}

const named = /"stored":"([0-9a-f]{64})"/g

export function waitsForStored(json: string): boolean {
  return [...json.matchAll(named)].some(([, sha256]) => !shelf.has(sha256!))
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export function storedMeshesIn(parts: unknown): readonly { readonly name: string; readonly sha256: string }[] {
  if (!Array.isArray(parts)) return []
  return parts.flatMap((part: unknown) => {
    if (!isRecord(part) || !isRecord(part.shape)) return []
    const json = JSON.stringify(part.shape)
    return [...json.matchAll(named)].map(([, sha256]) => ({ name: String(part.name), sha256: sha256! }))
  })
}

export function waitingMeshesOf(props: unknown): readonly string[] {
  if (!isRecord(props)) return []
  return [...new Set(storedMeshesIn(props.parts).map(({ sha256 }) => sha256))].filter((sha256) => !shelf.has(sha256))
}

export const waitingCube =
  "AQwIDAAAoMAAAKDAAACgwAAAIEEAACBBAAAgQQAAAAD+PwD+PwAAAP0/AP0/AP4//j8AAAD+PwD9PwAAAAAAAwEAAAAAAwEACAUDCAMEBQYCBQIDBgcBBgECBwgEBwQB"

export const shortDigest = (sha256: string) => sha256.slice(0, storedMeshFacts.shown)
