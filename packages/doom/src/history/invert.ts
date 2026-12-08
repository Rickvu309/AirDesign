import type { NodeId, Rev, WriteKey } from "../model/index.js"
import type { Landed, Doom, Write } from "../model/index.js"
import { parentOf, propOf, sameValue } from "../model/index.js"
import { boundBack } from "./bound-in-fold.js"
import { cellsOf, valueIn } from "./invert-run.js"
import { changedBlockLayers, keepInsertedRoots, linkedInserts, restoreInsertedBlock } from "./inserted-roots.js"
import { lineEndsBack } from "./line-ends-back.js"
import { linkKeptOff } from "./link-back.js"
import { onStandingLayers } from "./standing-layers.js"
import { pinnedSince } from "./definition-rules.js"

function depthIn(doom: Doom, node: NodeId): number {
  if (!doom.nodes.has(node)) return doom.nodes.size
  let depth = 0
  for (let at = parentOf(doom.nodes.get(node)); at != null && depth < doom.nodes.size; depth += 1)
    at = parentOf(doom.nodes.get(at.id))
  return depth
}

export function invert(before: Doom, after: Doom, edit: Landed, owned: ReadonlySet<Rev> = new Set()): readonly Write[] {
  const roots = new Set([...linkedInserts(edit.writes)].filter((node) => !before.nodes.has(node)))
  const { kept } = changedBlockLayers(after, roots, edit.rev, owned)
  const writes: Write[] = []
  const pinned = pinnedSince(after, [edit], (at) => at === edit.rev || owned.has(at))
  for (const { node, key } of [...cellsOf(edit), ...unboundBy(after, edit)]) {
    if (pinned.has(node)) continue
    const writer = after.revs.get(node)?.get(key)
    if (writer === undefined) continue
    if (key === "bound") {
      const back = boundOf(before, after, edit, owned, node, writer)
      if (back !== undefined) writes.push(back)
      continue
    }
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
    writes.push({ node, prop: key, value: valueIn(was, key), base: writer })
  }
  const linked = linkKeptOff(
    after,
    writes,
    edit.rev,
    (at) => at === edit.rev || owned.has(at),
    (node) => parentOf(before.nodes.get(node))?.id,
  )
  const measuredIn = new Map(linked.map(({ node }) => [node, parentOf(before.nodes.get(node))?.id ?? null]))
  const standing = keepInsertedRoots(
    after,
    onStandingLayers(after, linked, edit.rev, edit.rev, measuredIn, { before, writes: edit.writes }),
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

function boundOf(
  before: Doom,
  after: Doom,
  edit: Landed,
  owned: ReadonlySet<Rev>,
  node: NodeId,
  writer: Rev,
): Write | undefined {
  const was = before.nodes.get(node)
  if (was === undefined) return undefined
  const mine = writer === edit.rev || owned.has(writer)
  const restores = (prop: string) => {
    const at = after.revs.get(node)?.get(prop as WriteKey)
    if (at !== undefined && at > edit.rev && !owned.has(at)) return false
    return mine || edit.writes.some((write) => write.node === node && write.prop === prop)
  }
  const now = propOf(after.nodes.get(node), "bound")
  const value = boundBack(now, propOf(was, "bound"), restores)
  return sameValue(value ?? {}, now ?? {}) ? undefined : { node, prop: "bound", value, base: writer }
}

const unboundBy = (after: Doom, edit: Landed): readonly { node: NodeId; key: "bound" }[] =>
  [...new Set(edit.writes.map((write) => write.node))].flatMap((node) =>
    after.revs.get(node)?.get("bound") === edit.rev &&
    !edit.writes.some((write) => write.node === node && write.prop === "bound")
      ? [{ node, key: "bound" as const }]
      : [],
  )
