import * as doom from "@airdesign/doom"

export type Theirs = (node: doom.NodeId, prop: string) => boolean

type Made = { readonly before: doom.Doom; readonly writes: readonly doom.Write[] }

export const parentId = (fold: doom.Doom, node: doom.NodeId) => {
  const parent = doom.parentOf(fold.nodes.get(node))
  return parent === undefined ? undefined : (parent?.id ?? null)
}

export const writtenAfter =
  (fold: doom.Doom, rev: number): Theirs =>
  (node, prop) =>
    (fold.revs.get(node)?.get(prop as doom.WriteKey) ?? 0) > rev

const changesInside: doom.ByKind<boolean, "field"> = {
  type: true,
  parent: true,
  link: false,
  binding: false,
  mark: false,
  value: true,
  definition: true,
  film: true,
  theme: true,
  whole: true,
}

function handChange(pressed: doom.Doom, node: doom.NodeId, prop: doom.WriteKey, root: boolean): boolean {
  const cell = doom.cellOf(prop)
  if (cell.kind === "parent") return !root
  if (cell.kind !== "field") return changesInside[cell.kind]
  return !doom.keptByHand(cell.prop, root) || doom.unmarkedHandEdit(pressed.nodes.get(node), cell.prop)
}

export function detachedSince(
  pressed: doom.Doom,
  folds: readonly doom.Doom[],
  root: doom.NodeId,
  theirs: Theirs,
): boolean {
  const inside = new Set(folds.flatMap((fold) => doom.descendantsOf(fold, root).map((node) => node.id)))
  return [root, ...inside].some((node) =>
    [...(pressed.revs.get(node)?.keys() ?? [])].some(
      (prop) => theirs(node, prop) && handChange(pressed, node, prop, node === root),
    ),
  )
}

export function heldByBlock(made: Made, pressed: doom.Doom, node: doom.NodeId, theirs: Theirs): boolean {
  const roots = new Set(
    made.writes.flatMap((write) => (write.prop === "origin" && write.value != null ? [write.node] : [])),
  )
  const frames: doom.NodeId[] = []
  for (let at = parentId(pressed, node), hops = 0; at != null && hops <= pressed.nodes.size; hops += 1) {
    if (made.before.nodes.has(at)) return false
    frames.push(at)
    if (roots.has(at)) break
    at = parentId(pressed, at)
  }
  const root = frames.at(-1)
  if (root === undefined || !roots.has(root)) return false
  return frames.some((frame) =>
    [...(pressed.revs.get(frame)?.keys() ?? [])].some(
      (prop) => theirs(frame, prop) && !(frame === root && prop === "origin"),
    ),
  )
}

export const changedAfter =
  (made: Made, pressed: doom.Doom, at: number): Theirs =>
  (node, prop) =>
    writtenAfter(pressed, at)(node, prop) &&
    !doom.sameValue(
      (made.before.nodes.get(node) as Record<string, unknown> | undefined)?.[prop] ?? null,
      (pressed.nodes.get(node) as Record<string, unknown> | undefined)?.[prop] ?? null,
    )

export function keptLink(made: Made, pressed: doom.Doom, node: doom.NodeId): boolean {
  const kept = made.writes.findLast((write) => write.node === node && write.prop === "origin")
  return (
    kept !== undefined &&
    kept.value !== null &&
    doom.sameValue(doom.propOf(pressed.nodes.get(node), "origin") ?? null, kept.value)
  )
}
