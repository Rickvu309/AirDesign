import type * as doom from "@airdesign/doom"

export function noteDetached(detached: Map<doom.NodeId, number>, writes: readonly doom.Write[], op: number): void {
  for (const write of writes)
    if (write.prop === "origin" && write.value === null && !detached.has(write.node)) detached.set(write.node, op)
}

export function detachedNote(detached: ReadonlyMap<doom.NodeId, number>, node: doom.NodeId): string {
  const by = detached.get(node)
  return by === undefined
    ? "Choose a block to update its props. This layer is not one, or an edit to a layer inside it detached it."
    : `Choose a block to update its props. Operation ${String(by)} detached this one by changing a layer inside it, so update its props before operation ${String(by)}.`
}
