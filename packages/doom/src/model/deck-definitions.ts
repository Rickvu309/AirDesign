import { bytesOf, limits } from "./limits.js"
import { type JsonObject, type Reader, describe, naming, reject, unsafe } from "./read-kit.js"

export type DeckDefinitions = Readonly<Record<string, JsonObject>>
export type DefinitionWriteKey = `definitions.${string}`

export const definitionLimits = { count: 64, bytes: limits.row, total: 500_000, depth: 128, v: 1_000_000 } as const

const keyPattern = /^(deck\/[a-z][a-z0-9-]{0,62})@([1-9][0-9]{0,6})$/
const writePrefix = "definitions."

export type DefinitionKey = { readonly name: string; readonly v: number }

export function readDefinitionKey(raw: unknown): DefinitionKey | undefined {
  if (typeof raw !== "string") return undefined
  const found = keyPattern.exec(raw)
  if (found === null) return undefined
  const v = Number(found[2])
  return v > definitionLimits.v ? undefined : { name: found[1]!, v }
}

export const definitionKey = (name: string, v: number): string => `${name}@${String(v)}`

export const isDefinitionWriteKey = (key: string): key is DefinitionWriteKey => key.startsWith(writePrefix)

export function readDefinitionWriteKey(raw: unknown): DefinitionWriteKey | undefined {
  if (typeof raw !== "string" || !isDefinitionWriteKey(raw)) return undefined
  return readDefinitionKey(raw.slice(writePrefix.length)) === undefined ? undefined : raw
}

export const entryOf = (key: DefinitionWriteKey): string => key.slice(writePrefix.length)

export const definitionWriteKey = (entry: string): DefinitionWriteKey => `${writePrefix}${entry}`

const sizes = new WeakMap<object, number>()

function jsonSize(raw: unknown, depth: number, size: number, strict: boolean): number {
  if (size >= definitionLimits.bytes) return size
  if (raw === null || typeof raw === "boolean") return size + 5
  if (typeof raw === "number") return Number.isFinite(raw) || !strict ? size + String(raw).length : reject()
  if (typeof raw === "string") {
    if (size + raw.length >= definitionLimits.bytes) return size + raw.length
    return strict && unsafe.test(raw) ? reject() : size + bytesOf(raw) + 2
  }
  if (typeof raw !== "object") return strict ? reject() : size + 1
  if (depth >= definitionLimits.depth) return strict ? reject("limit") : definitionLimits.bytes
  size += 2
  if (Array.isArray(raw)) {
    for (const each of raw as unknown[]) {
      size = jsonSize(each, depth + 1, size, strict) + 1
      if (size >= definitionLimits.bytes) return size
    }
    return size
  }
  const prototype = Object.getPrototypeOf(raw) as unknown
  if (strict && prototype !== Object.prototype && prototype !== null) return reject()
  for (const key of Object.keys(raw)) {
    if (size + key.length >= definitionLimits.bytes) return size + key.length
    if (strict && unsafe.test(key)) return reject()
    size = jsonSize((raw as Record<string, unknown>)[key], depth + 1, size + bytesOf(key) + 4, strict)
    if (size >= definitionLimits.bytes) return size
  }
  return size
}

export function entryBytes(value: JsonObject): number {
  const known = sizes.get(value)
  if (known !== undefined) return known
  const size = jsonSize(value, 0, 0, true)
  sizes.set(value, size)
  return size
}

export const definitionBytes = (raw: unknown): number => jsonSize(raw, 0, 0, false)

export function readDefinitionEntry(entry: string, raw: unknown): JsonObject {
  const key = readDefinitionKey(entry) ?? reject()
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return reject()
  const value = raw as JsonObject
  if (value.definition !== key.name || value.v !== key.v) return reject()
  return entryBytes(value) >= definitionLimits.bytes ? reject("limit") : value
}

export const readDefinitions: Reader<DeckDefinitions> = describe(
  (raw: unknown): DeckDefinitions => {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return reject()
    const entries = Object.keys(raw)
    if (entries.length === 0) return reject()
    if (entries.length > definitionLimits.count) return naming(entries[definitionLimits.count]!, () => reject("limit"))
    const read: Record<string, JsonObject> = {}
    let total = 0
    for (const entry of entries) {
      const value = naming(entry, () => readDefinitionEntry(entry, (raw as Record<string, unknown>)[entry]))
      total += entryBytes(value)
      if (total > definitionLimits.total) return naming(entry, () => reject("limit"))
      read[entry] = value
    }
    return read
  },
  () => ({
    definitions: {
      key: keyPattern.source,
      count: definitionLimits.count,
      bytes: definitionLimits.bytes,
      total: definitionLimits.total,
      json: definitionLimits.depth,
    },
  }),
)

export function withDefinition(
  map: DeckDefinitions | undefined,
  entry: string,
  value: JsonObject | null,
): DeckDefinitions | undefined {
  const next: Record<string, JsonObject> = { ...map }
  if (value === null) delete next[entry]
  else next[entry] = value
  return Object.keys(next).length === 0 ? undefined : next
}

export function fitsDefinitions(map: DeckDefinitions | undefined): boolean {
  const values = Object.values(map ?? {})
  return (
    values.length <= definitionLimits.count &&
    values.reduce((sum, value) => sum + entryBytes(value), 0) <= definitionLimits.total
  )
}

export const isDeckBlock = (block: string): boolean => block.startsWith("deck/")

export function namedDefinition(origin: { readonly block: string; readonly v?: number } | undefined) {
  if (origin === undefined || !isDeckBlock(origin.block)) return undefined
  return definitionKey(origin.block, origin.v ?? 1)
}
