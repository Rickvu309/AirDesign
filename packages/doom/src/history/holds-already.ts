import type { Node, Write } from "../model/index.js"
import { sameValue } from "../model/index.js"

export function holdsAlready(node: Node, read: Write): boolean {
  if (read.prop.startsWith("theme") || read.blockUndo !== undefined) return false
  return sameValue((node as unknown as Readonly<Record<string, unknown>>)[read.prop] ?? null, read.value ?? null)
}
