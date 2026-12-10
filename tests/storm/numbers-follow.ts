import * as doom from "@airdesign/doom"
import { blockOf, propsAt, staleNumbers } from "@airdesign/taste"
import { numbersApart } from "@airdesign/taste/testing"
import { blockRoots } from "./blocks.js"
import type { Ledger } from "./ledger.js"

export type NumbersOff = {
  readonly off?: string
  readonly kind?: "drawn" | "unnamed"
  readonly typed: number
  readonly relinked: number
}

const nodeOf = (cell: string) => cell.slice(0, cell.lastIndexOf("/")) as doom.NodeId

export function relinkedByUndo(ledger: Ledger): ReadonlySet<doom.NodeId> {
  const relinked = new Set<doom.NodeId>()
  for (const landing of ledger.landings) {
    if (landing.kind === "undo")
      for (const cell of landing.written) if (cell.endsWith("/origin")) relinked.add(nodeOf(cell))
    const source = ledger.copies.get(landing.once)
    if (source !== undefined && relinked.has(source)) for (const cell of landing.written) relinked.add(nodeOf(cell))
  }
  return relinked
}

export function numbersOff(fold: doom.Doom, ledger: Ledger): NumbersOff {
  const writes = [...ledger.hand.values()].flatMap((hands) => hands.filter((hand) => hand.prop === "text"))
  const typed = new Set(writes.map((hand) => hand.node))
  const words = new Set(writes.map((hand) => (hand.value as { readonly chars?: string } | undefined)?.chars))
  const relinked = relinkedByUndo(ledger)
  const stale = staleNumbers(
    fold,
    doom.slidesOf(fold).map(({ id }) => id),
  )
  const named = new Set([...stale.found.map(({ node }) => node), ...stale.unchecked])
  let kept = 0
  let skipped = 0
  for (const root of blockRoots(fold)) {
    const origin = doom.propOf(fold.nodes.get(root), "origin")!
    if (blockOf(origin.block) === undefined) continue
    if (relinked.has(root)) {
      skipped += 1
      continue
    }
    const props = propsAt(origin)
    const drawn = new Map<string, string[]>()
    for (const node of doom.descendantsOf(fold, root)) {
      const text = doom.propOf(node, "text")
      const name = doom.propOf(node, "name")
      if (text === undefined || name === undefined) continue
      const marked = Object.keys(doom.propOf(node, "hand") ?? {}).some((field) => field.startsWith("text"))
      if (!marked && !typed.has(node.id) && !words.has(text.chars)) {
        drawn.set(name, [...(drawn.get(name) ?? []), text.chars])
        continue
      }
      kept += 1
      const [apart] = marked && !named.has(node.id) ? numbersApart(props, new Map([[name, [text.chars]]])) : []
      if (apart !== undefined)
        return {
          off: `${root} (${origin.block}): ${apart}, kept by hand and not named stale-number`,
          kind: "unnamed",
          typed: kept,
          relinked: skipped,
        }
    }
    const [off] = numbersApart(props, drawn)
    if (off !== undefined)
      return { off: `${root} (${origin.block}): ${off}`, kind: "drawn", typed: kept, relinked: skipped }
  }
  return { typed: kept, relinked: skipped }
}
