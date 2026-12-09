import type { Doom, Landed, NodeId, Rev, Write } from "../model/index.js"
import { descendantsOf } from "../model/index.js"

const reachesInside = ({ prop, value }: Write): boolean =>
  (prop === "origin" && value !== null) || (prop === "parent" && value === null)

const touchedBy = (doom: Doom, landed: Landed): ReadonlySet<NodeId> =>
  new Set(
    landed.writes.flatMap((write) => [
      write.node,
      ...(reachesInside(write) ? descendantsOf(doom, write.node).map((child) => child.id) : []),
    ]),
  )

export function movedUnderRunUndo(doom: Doom, landed: Landed, read: Rev): boolean {
  if (read > doom.rev) return true
  const run = landed.runUndo === undefined ? undefined : doom.runs.get(landed.runUndo.run)
  if (run !== undefined && run.wrote > read) return true
  return [...touchedBy(doom, landed)].some((node) => [...(doom.revs.get(node)?.values() ?? [])].some((at) => at > read))
}
