import { bytesOf } from "@airdesign/doom"
import { isRecord } from "./scene-read.js"

const inOrder = (_: string, value: unknown): unknown =>
  isRecord(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value

export const studioKey = (raw: Readonly<Record<string, unknown>>): string => JSON.stringify(raw, inOrder)

export function keptStudios<T extends object>(mostBytes: number) {
  const kept = new Map<string, { readonly value: T; readonly bytes: number }>()
  let held = 0
  return {
    get: (key: string): T | undefined => {
      const found = kept.get(key)
      if (found === undefined) return undefined
      kept.delete(key)
      kept.set(key, found)
      return found.value
    },
    keep: (key: string, value: T): void => {
      if (kept.has(key)) return
      const bytes = bytesOf(key) + bytesOf(JSON.stringify(value))
      kept.set(key, { value, bytes })
      held += bytes
      for (const [oldest, each] of kept) {
        if (held <= mostBytes) break
        kept.delete(oldest)
        held -= each.bytes
      }
    },
  }
}
