import * as doom from "@airdesign/doom"
import type { Miss } from "./rules.js"

export function* strayEntries(
  node: doom.NodeId,
  was: unknown,
  now: unknown,
  written: ReadonlySet<string>,
): Generator<Miss> {
  const before = (was ?? {}) as Readonly<Record<string, unknown>>
  const after = (now ?? {}) as Readonly<Record<string, unknown>>
  for (const entry of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const field = `definitions.${entry}`
    if (written.has(`${node}/${field}`) || JSON.stringify(before[entry]) === JSON.stringify(after[entry])) continue
    yield {
      node,
      field,
      detail: `${node}/${field}: ${before[entry] === undefined ? "absent" : "held"} -> ${after[entry] === undefined ? "absent" : "held"}`,
    }
  }
}

const heldIn = (fold: doom.Doom) => doom.propOf(doom.deckNode(fold), "definitions") ?? {}

export function goneLink(after: doom.Doom, value: unknown): boolean {
  const origin = value as { readonly block?: unknown; readonly v?: number } | null | undefined
  if (typeof origin?.block !== "string" || !origin.block.startsWith("deck/")) return false
  return !Object.hasOwn(heldIn(after), `${origin.block}@${String(origin.v ?? 1)}`)
}

export function danglingLink(fold: doom.Doom): string | undefined {
  for (const node of fold.nodes.values()) {
    const origin = doom.propOf(node, "origin")
    if (origin !== undefined && doom.onDeck(fold.nodes, node.id) && goneLink(fold, origin))
      return `${node.id} names ${origin.block}@${String(origin.v ?? 1)}, which the deck does not hold`
  }
  return undefined
}
