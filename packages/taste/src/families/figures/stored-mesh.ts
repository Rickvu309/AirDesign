import * as doom from "@airdesign/doom"
import { counts } from "../../tree/index.js"
import { fromBase64, unpackBytes } from "../packed/index.js"
import { refuse } from "./mesh-math.js"

const storedMeshFacts = counts({ keptBytes: 67_108_864, shown: 8, storedFrom: 1024 })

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

export function shelvedMeshes(json: string): readonly (readonly [string, Uint8Array])[] {
  const asked = new Set([...json.matchAll(named)].map(([, sha256]) => sha256!))
  return [...asked].flatMap((sha256) => {
    const bytes = shelf.get(sha256)
    return bytes === undefined ? [] : [[sha256, bytes] as const]
  })
}

export function storedModelsIn(nodes: Iterable<doom.Node>): ReadonlySet<string> {
  const found = new Set<string>()
  for (const node of nodes) {
    const origin = doom.propOf(node, "origin")
    if (origin?.block !== "figure") continue
    for (const { sha256 } of storedMeshesIn(origin.props.parts)) found.add(sha256)
  }
  return found
}

const largeData = (part: unknown): string | undefined => {
  if (!isRecord(part) || !isRecord(part.shape) || part.shape.kind !== "mesh") return undefined
  const { data, stored } = part.shape
  return typeof data === "string" && stored === undefined && data.length >= storedMeshFacts.storedFrom
    ? data
    : undefined
}

const decoded = (data: string): Uint8Array | undefined => {
  try {
    const bytes = fromBase64(data)
    unpackBytes(bytes)
    return bytes
  } catch {
    return undefined
  }
}

export async function storeModels(
  props: unknown,
  keep: (bytes: Uint8Array) => Promise<string | undefined>,
): Promise<unknown> {
  if (!isRecord(props) || !Array.isArray(props.parts)) return props
  const stored = new Map<string, string>()
  for (const data of new Set(props.parts.flatMap((part: unknown) => largeData(part) ?? []))) {
    const bytes = decoded(data)
    const sha256 = bytes === undefined ? undefined : await keep(bytes)
    if (bytes === undefined || sha256 === undefined || !digest.test(sha256)) continue
    keepStoredMesh(sha256, bytes)
    stored.set(data, sha256)
  }
  if (stored.size === 0) return props
  const parts = props.parts.map((part: unknown) => {
    const data = largeData(part)
    const sha256 = data === undefined ? undefined : stored.get(data)
    if (sha256 === undefined || !isRecord(part) || !isRecord(part.shape)) return part
    const { data: _data, ...shape } = part.shape
    return { ...part, shape: { ...shape, stored: sha256 } }
  })
  return { ...props, parts }
}
