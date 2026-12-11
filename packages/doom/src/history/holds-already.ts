import type { Cell, Node, Write } from "../model/index.js"
import { holderOf, sameValue } from "../model/index.js"

export function holdsAlready(node: Node, read: Write, cell: Cell): boolean {
  if (holderOf(cell) === "theme" || read.blockUndo !== undefined) return false
  return sameValue((node as unknown as Readonly<Record<string, unknown>>)[read.prop] ?? null, read.value ?? null)
}
