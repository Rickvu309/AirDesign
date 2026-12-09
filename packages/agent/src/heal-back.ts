import * as doom from "@airdesign/doom"
import { variablesOf } from "@airdesign/taste"

import type { UndoHost } from "./deck-host.js"

const pieceBytes = doom.limits.body / 4

export function cameBack(after: doom.Doom, writes: readonly doom.Write[]): ReadonlySet<doom.NodeId> {
  const nodes = new Set<doom.NodeId>()
  for (const { node, prop } of writes) {
    nodes.add(node)
    if (prop === "parent") for (const inner of doom.descendantsOf(after, node)) nodes.add(inner.id)
  }
  return nodes
}

function pieceOf(writes: readonly doom.Write[]): readonly doom.Write[] {
  const byNode = new Map<doom.NodeId, doom.Write[]>()
  for (const write of writes) byNode.set(write.node, [...(byNode.get(write.node) ?? []), write])
  const piece: doom.Write[] = []
  let bytes = 0
  for (const own of byNode.values()) {
    const size = doom.bytesOf(JSON.stringify(own))
    if (piece.length > 0 && bytes + size > pieceBytes) break
    piece.push(...own)
    bytes += size
  }
  return piece
}

export async function healBack(
  host: UndoHost,
  opened: { readonly deck: Parameters<UndoHost["open"]>[0]; readonly fold: doom.Doom },
  nodes: ReadonlySet<doom.NodeId>,
  by: Pick<doom.Edit, "once" | "author" | "runUndo">,
): Promise<void> {
  let fold = opened.fold
  const left = new Set(nodes)
  for (let piece = 1; left.size > 0; piece += 1) {
    const writes = pieceOf(doom.healWrites(fold, variablesOf, left))
    if (writes.length === 0) return
    const edit = doom.onTop(fold, {
      once: `${by.once.slice(0, 100)}-heal-${String(piece)}`,
      author: by.author,
      writes,
      readBase: fold.rev,
      ...(by.runUndo === undefined ? {} : { runUndo: by.runUndo }),
    })
    const next = doom.applyEdit(fold, { ...edit, rev: doom.rev(fold.rev + 1) })
    if (doom.isRefusal(next)) return
    const landed = await host.edit(opened.deck, edit)
    if (!landed.ok || landed.rev !== next.rev) return
    fold = next
    for (const { node } of writes) left.delete(node)
  }
}
