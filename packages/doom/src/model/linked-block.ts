import { fieldValue, restyles, withValueAt } from "./bound.js"
import { sameValue } from "./changing-writes.js"
import type { Doom, Write } from "./doom.js"
import { isLive, parentOf, propOf } from "./doom-walk.js"
import { isHandWriteKey } from "./hand-marks.js"
import type { NodeId } from "./ids.js"
import type { Props, WriteKey } from "./props.js"

const handEdits: ReadonlySet<WriteKey> = new Set(["text", "fills", "strokes", "hidden"])
const rootPlacement: ReadonlySet<WriteKey> = new Set([
  "box",
  "sizing",
  "cell",
  "plot",
  "graph",
  "absolute",
  "name",
  "locked",
])

export const keptByHand = (prop: WriteKey, root: boolean): boolean =>
  handEdits.has(prop) || (root && rootPlacement.has(prop))

type Up = (id: NodeId) => NodeId | undefined

function rootsHolding(fold: Doom, from: NodeId | undefined, up: Up): readonly NodeId[] {
  const roots: NodeId[] = []
  for (let at = from, hops = 0; at !== undefined && hops <= fold.nodes.size; at = up(at), hops += 1)
    if (propOf(fold.nodes.get(at), "origin") !== undefined) roots.push(at)
  return roots
}

export function detachingWrites(fold: Doom, writes: readonly Write[]): readonly Write[] {
  const placed = new Map(
    writes.flatMap((write) => (write.prop === "parent" ? [[write.node, write.value as Props["parent"]] as const] : [])),
  )
  const before: Up = (id) => parentOf(fold.nodes.get(id))?.id
  const after: Up = (id) => (placed.has(id) ? placed.get(id)?.id : before(id))
  const detached = new Set<NodeId>()
  for (const write of writes) {
    if (write.prop === "type" || isHandWriteKey(write.prop)) continue
    if (write.prop === "parent") {
      for (const root of rootsHolding(fold, before(write.node), before)) detached.add(root)
      for (const root of rootsHolding(fold, after(write.node), after)) detached.add(root)
      continue
    }
    for (const root of [...rootsHolding(fold, write.node, before), ...rootsHolding(fold, write.node, after)])
      if (!keptByHand(write.prop, root === write.node)) detached.add(root)
  }
  const relinked = new Set(writes.flatMap((write) => (write.prop === "origin" ? [write.node] : [])))
  return [...detached]
    .filter((root) => !relinked.has(root) && isLive(fold.nodes.get(root)) && placed.get(root) !== null)
    .map((node) => ({ node, prop: "origin", value: null }))
}

function followsLook(fold: Doom, write: Write, bound: unknown): boolean {
  const fields = Object.keys((bound ?? {}) as object).filter((field) => field.split(".")[0] === write.prop)
  if (fields.length === 0) return false
  const was = (fold.nodes.get(write.node) as Readonly<Record<string, unknown>> | undefined)?.[write.prop]
  const [held, sent] = [{ [write.prop]: was }, { [write.prop]: write.value }]
  if (fields.some((field) => fieldValue(held, field) === undefined || fieldValue(sent, field) === undefined))
    return false
  const looked = fields.reduce<unknown>(
    (at, field) => withValueAt(at, field.split(".").slice(1), fieldValue(sent, field)),
    was,
  )
  return sameValue(looked, write.value)
}

export function completedEdit<E extends { readonly writes: readonly Write[]; readonly readBase?: unknown }>(
  fold: Doom,
  edit: E,
): E {
  if (edit.readBase !== undefined) return edit
  const tied = new Map(edit.writes.flatMap((write) => (write.prop === "bound" ? [[write.node, write.value]] : [])))
  const restyled = edit.writes.some((write) => fold.nodes.get(write.node)?.type === "deck" && restyles(write.prop))
  const boundOf = (node: NodeId) =>
    tied.has(node) ? tied.get(node) : restyled ? propOf(fold.nodes.get(node), "bound") : undefined
  const detaching = detachingWrites(
    fold,
    edit.writes.filter((write) => write.prop !== "bound" && !followsLook(fold, write, boundOf(write.node))),
  )
  return detaching.length === 0 ? edit : { ...edit, writes: [...edit.writes, ...detaching] }
}
