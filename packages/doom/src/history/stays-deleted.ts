import { type Doom, type NodeId, type Write, parentLanding } from "../model/index.js"

export const takesBackDelete = (doom: Doom, write: Write) => parentLanding(doom, [write], write) === "restore"

export function staysDeleted(doom: Doom, writes: readonly Write[]): Set<NodeId> {
  const dropping = new Set<NodeId>()
  const restoring = new Set<NodeId>()
  for (const write of writes) {
    const fate = parentLanding(doom, writes, write)
    if (fate === "drop") dropping.add(write.node)
    else if (fate === "restore") restoring.add(write.node)
  }
  for (const id of restoring) dropping.delete(id)
  return dropping
}
