import type { NodeId, Rev } from "./ids.js"
import { type PropName, type WriteKey } from "./props.js"
import type { Landed, Doom, Write } from "./doom.js"
import { propOf } from "./doom-walk.js"
import { changedBlockLayers, keepInsertedRoots, restoreInsertedBlock } from "./inserted-roots.js"
import { lineEndsBack } from "./line-ends-back.js"
import { onStandingLayers } from "./standing-layers.js"
import { type Theme as ThemeValue, type ThemeKey, themeKeys, themeValueAt } from "./theme.js"

function keysOf(edit: Landed): readonly { readonly node: NodeId; readonly key: WriteKey }[] {
  const seen = new Set<string>()
  const keys: { node: NodeId; key: WriteKey }[] = []
  for (const { node, prop } of edit.writes) {
    if (prop === "type") continue
    for (const key of prop === "theme" ? themeKeys : [prop]) {
      if (seen.has(`${node}/${key}`)) continue
      seen.add(`${node}/${key}`)
      keys.push({ node, key })
    }
  }
  return keys
}

const parentIn = (doom: Doom, node: NodeId) =>
  (doom.nodes.get(node) as { parent?: { readonly id: NodeId } | null } | undefined)?.parent ?? null

function depthIn(doom: Doom, node: NodeId): number {
  if (!doom.nodes.has(node)) return doom.nodes.size
  let depth = 0
  for (let at = parentIn(doom, node); at !== null && depth < doom.nodes.size; at = parentIn(doom, at.id)) depth += 1
  return depth
}

export function invert(before: Doom, after: Doom, edit: Landed, owned: ReadonlySet<Rev> = new Set()): readonly Write[] {
  const inserted = edit.writes.flatMap(({ node, prop }) => (prop === "type" && !before.nodes.has(node) ? [node] : []))
  const { kept } = changedBlockLayers(after, inserted, (node) =>
    [...(after.revs.get(node)?.values() ?? [])].some((at) => at > edit.rev && !owned.has(at)),
  )
  const writes: Write[] = []
  for (const { node, key } of keysOf(edit)) {
    const writer = after.revs.get(node)?.get(key)
    if (writer === undefined) continue
    if (writer !== edit.rev && !owned.has(writer)) {
      const wrote = edit.writes.findLast((write) => write.node === node && write.prop === "geometry")?.value
      const ends =
        key === "geometry"
          ? lineEndsBack(propOf(before.nodes.get(node), "geometry"), propOf(after.nodes.get(node), "geometry"), wrote)
          : undefined
      if (ends !== undefined) writes.push({ node, prop: key, value: ends, base: writer })
      continue
    }
    const was = before.nodes.get(node)
    if (was === undefined) {
      if (key === "parent" && !kept.has(node)) writes.push({ node, prop: key, value: null, base: writer })
      continue
    }
    const value = key.startsWith("theme.")
      ? themeValueAt((was as { theme: ThemeValue }).theme, key as ThemeKey)
      : (was as Record<string, unknown>)[key as PropName]
    writes.push({ node, prop: key, value: value ?? null, base: writer })
  }
  const measuredIn = new Map(writes.map(({ node }) => [node, parentIn(before, node)?.id ?? null]))
  const standing = keepInsertedRoots(
    after,
    onStandingLayers(after, writes, edit.rev, edit.rev, measuredIn, { before, writes: edit.writes }),
    (node) => !before.nodes.has(node),
  )
  const moves = standing.filter((each) => each.prop === "parent" && each.value !== null)
  const depths = new Map(moves.map((each) => [each.node, depthIn(before, each.node)]))
  moves.sort((one, other) => depths.get(one.node)! - depths.get(other.node)!)
  return [
    ...moves,
    ...edit.writes.flatMap((write) =>
      write.blockUndo === "discard" ? restoreInsertedBlock(before, after, write.node) : [],
    ),
    ...standing.filter((each) => each.prop !== "parent"),
    ...standing.filter((each) => each.prop === "parent" && each.value === null),
  ]
}
