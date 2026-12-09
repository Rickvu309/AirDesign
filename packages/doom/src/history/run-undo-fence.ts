import type { Doom, Landed, NodeId, Rev } from "../model/index.js"
import { descendantsOf } from "../model/index.js"

const touchedBy = (doom: Doom, landed: Landed): ReadonlySet<NodeId> =>
  new Set(
    landed.writes.flatMap(({ node, prop, value }) => [
      node,
      ...(prop === "origin" && value !== null ? descendantsOf(doom, node).map((child) => child.id) : []),
    ]),
  )

export function movedUnderRunUndo(doom: Doom, landed: Landed, read: Rev): boolean {
  if (read > doom.rev) return true
  const run = landed.runUndo === undefined ? undefined : doom.runs.get(landed.runUndo.run)
  if (run !== undefined && run.wrote > read) return true
  return [...touchedBy(doom, landed)].some((node) => [...(doom.revs.get(node)?.values() ?? [])].some((at) => at > read))
}
