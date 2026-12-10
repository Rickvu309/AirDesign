import * as doom from "@airdesign/doom"

function blocksAbove(view: doom.Doom, id: doom.NodeId): readonly doom.NodeId[] {
  const roots: doom.NodeId[] = []
  for (let at: doom.NodeId | undefined = id, hops = 0; at !== undefined && hops <= view.nodes.size; hops += 1) {
    const node = view.nodes.get(at)
    if (doom.propOf(node, "origin") !== undefined) roots.push(at)
    at = doom.parentOf(node)?.id
  }
  return roots
}

export const insideBlock = (view: doom.Doom, id: doom.NodeId): boolean => blocksAbove(view, id).length > 0

export function blockName(view: doom.Doom, root: doom.NodeId): string {
  const block = doom.propOf(view.nodes.get(root), "origin")?.block ?? ""
  const words = block.replace(/^deck\//, "").replaceAll("-", " ")
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function selectionBlock(view: doom.Doom, ids: readonly doom.NodeId[]): string | undefined {
  const roots = new Set(ids.map((id) => blocksAbove(view, id)[0]))
  const [root] = roots
  return roots.size === 1 && root !== undefined ? blockName(view, root) : undefined
}

export function detachedBlocks(
  before: doom.Doom,
  after: doom.Doom,
  writes: readonly doom.Write[],
): readonly doom.NodeId[] {
  const roots = new Set<doom.NodeId>()
  if (writes.length > 0 && writes.every((write) => write.prop === "origin")) return []
  for (const write of writes) {
    for (const root of blocksAbove(before, write.node)) roots.add(root)
    const parent = write.prop === "parent" ? (write.value as doom.Props["parent"])?.id : undefined
    if (parent !== undefined) for (const root of blocksAbove(before, parent)) roots.add(root)
  }
  return [...roots].filter((root) => {
    const now = after.nodes.get(root)
    return doom.isLive(now) && doom.propOf(now, "origin") === undefined
  })
}

export function unlinkedBlocks(before: doom.Doom, after: doom.Doom): readonly string[] {
  return [...after.nodes.values()].flatMap((node) => {
    if (doom.propOf(node, "origin") !== undefined || !doom.onDeck(after.nodes, node.id)) return []
    const was = before.nodes.get(node.id)
    const back = doom.propOf(was, "origin") !== undefined && !doom.onDeck(before.nodes, node.id)
    const wrote = before.revs.get(node.id)?.get("origin") !== after.revs.get(node.id)?.get("origin")
    if (!back && !(wrote && doom.propOf(was, "origin") === undefined)) return []
    return [back ? blockName(before, node.id) : (doom.propOf(node, "name") ?? "block")]
  })
}
