import * as doom from "@airdesign/doom"
import { nextAt } from "./blocks.js"
import type { Plant } from "./storm.js"

const drawnProps = (fold: doom.Doom, root: doom.NodeId, node: doom.NodeId, next: doom.TreeNode) => {
  const props = nextAt(fold, root, node, next)?.props
  return typeof props === "object" ? (props as Readonly<Record<string, unknown>>) : undefined
}

const replaced = (edit: doom.Edit, fold: doom.Doom, writes: readonly doom.Write[]): doom.Edit => {
  const cells = new Set(writes.map((write) => `${write.node}/${write.prop}`))
  const based = writes.map((write) => {
    const base = fold.revs.get(write.node)?.get(write.prop)
    return base === undefined ? write : { ...write, base }
  })
  return { ...edit, writes: [...edit.writes.filter((write) => !cells.has(`${write.node}/${write.prop}`)), ...based] }
}

export const redrawDropsRecolour: Plant = (edit, fold, ledger) => {
  const redraw = ledger.redraws.get(edit.once)
  if (redraw === undefined) return edit
  const writes = doom.descendantsOf(fold, redraw.root).flatMap((node) => {
    const drawn = drawnProps(fold, redraw.root, node.id, redraw.next)
    const fills = drawn?.fills ?? null
    return drawn === undefined || doom.sameValue(fills, doom.propOf(node, "fills") ?? null)
      ? []
      : [{ node: node.id, prop: "fills" as const, value: fills }]
  })
  return replaced(edit, fold, writes)
}

export const callDropsFill: Plant = (edit, _fold, ledger) => {
  if (!ledger.lookFirst.has(edit.once)) return edit
  const hand = new Set((ledger.hand.get(edit.once) ?? []).map((write) => write.node))
  return { ...edit, writes: edit.writes.filter((write) => write.prop !== "fills" || !hand.has(write.node)) }
}

export const redrawRebindsWidth: Plant = (edit, fold, ledger) => {
  const redraw = ledger.redraws.get(edit.once)
  const props = redraw?.next.props
  if (redraw === undefined || typeof props !== "object") return edit
  const box = doom.propOf(fold.nodes.get(redraw.root), "box")
  const drawn = (props as { readonly box?: doom.Props["box"] }).box
  if (box === undefined || drawn === undefined || box.w === drawn.w) return edit
  const bound = doom.propOf(fold.nodes.get(redraw.root), "bound") ?? {}
  return replaced(edit, fold, [
    { node: redraw.root, prop: "box", value: { ...box, w: drawn.w } },
    { node: redraw.root, prop: "bound", value: { ...bound, "box.w": "layout.region.body.w" } },
  ])
}

export const duplicateTakesChild: Plant = (edit, fold, ledger) => {
  const source = ledger.copies.get(edit.once)
  const copy = edit.writes.find(
    (write) =>
      write.prop === "parent" &&
      write.value !== null &&
      (write.value as { readonly id: doom.NodeId }).id === doom.parentOf(fold.nodes.get(source!))?.id,
  )
  const child = source === undefined ? undefined : doom.childrenOf(fold, source)[0]
  if (copy === undefined || child === undefined) return edit
  return replaced(edit, fold, [{ node: child.id, prop: "parent", value: { id: copy.node, at: "a0" } }])
}

export const undoKeepsOneLayer: Plant = (edit, _fold, ledger) => {
  const first = edit.writes.find((write) => write.prop !== "parent")?.node
  return ledger.undos.has(edit.once) && first !== undefined
    ? { ...edit, writes: edit.writes.filter((write) => write.node === first) }
    : edit
}
