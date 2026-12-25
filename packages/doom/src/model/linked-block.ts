import { fieldValue, restyles, withValueAt } from "./bound.js"
import { sameValue } from "./changing-writes.js"
import type { Doom, Node, Write } from "./doom.js"
import { isLive, parentOf, propOf } from "./doom-walk.js"
import { type ByKind, type Cell, type FieldProp, cellKinds, cellOf, keptByHand } from "./cell-kinds.js"
import { handFields, handWriteKey, markedInside } from "./hand-marks.js"
import type { NodeId } from "./ids.js"
import type { Props, WriteKey } from "./props.js"

export function unmarkedHandEdit(node: Node | undefined, prop: FieldProp): boolean {
  if (cellKinds[prop] !== "kept") return false
  const hand: Readonly<Record<string, true>> = propOf(node, "hand") ?? {}
  return hand[prop] !== true && !Object.keys(hand).some((field) => field.startsWith(`${prop}.`))
}

const changesInside: ByKind<boolean, "field"> = {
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

export const changedByHand = (cell: Cell, node: Node | undefined, root: boolean): boolean => {
  if (cell.kind === "field") return !keptByHand(cell.prop, root) || unmarkedHandEdit(node, cell.prop)
  return cell.kind === "parent" ? !root : changesInside[cell.kind]
}

type Up = (id: NodeId) => NodeId | undefined

function rootsHolding(fold: Doom, from: NodeId | undefined, up: Up): readonly NodeId[] {
  const roots: NodeId[] = []
  for (let at = from, hops = 0; at !== undefined && hops <= fold.nodes.size; at = up(at), hops += 1)
    if (propOf(fold.nodes.get(at), "origin") !== undefined) roots.push(at)
  return roots
}

const names = (fold: Doom, write: Write): boolean => {
  const held: Readonly<Record<string, string>> = propOf(fold.nodes.get(write.node), "bound") ?? {}
  return Object.entries(write.value ?? {}).some(([field, name]) => held[field] !== name)
}

const detaches: ByKind<"never" | "moved" | "always" | "naming" | "unless-kept"> = {
  field: "unless-kept",
  parent: "moved",
  binding: "naming",
  link: "always",
  type: "never",
  mark: "never",
  value: "never",
  definition: "never",
  film: "never",
  theme: "never",
  whole: "never",
}

export function detachingWrites(fold: Doom, writes: readonly Write[]): readonly Write[] {
  const placed = new Map(
    writes.flatMap((write) => (write.prop === "parent" ? [[write.node, write.value as Props["parent"]] as const] : [])),
  )
  const before: Up = (id) => parentOf(fold.nodes.get(id))?.id
  const after: Up = (id) => (placed.has(id) ? placed.get(id)?.id : before(id))
  const detached = new Set<NodeId>()
  for (const write of writes) {
    const cell = cellOf(write.prop)
    const detach = detaches[cell.kind]
    if (detach === "never" || (detach === "naming" && !names(fold, write))) continue
    if (detach === "moved") {
      for (const root of rootsHolding(fold, before(write.node), before)) detached.add(root)
      for (const root of rootsHolding(fold, after(write.node), after)) detached.add(root)
      continue
    }
    for (const root of [...rootsHolding(fold, write.node, before), ...rootsHolding(fold, write.node, after)])
      if (cell.kind !== "field" || !keptByHand(cell.prop, root === write.node)) detached.add(root)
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

const minimums: ReadonlySet<string> = new Set(["sizing.minW", "sizing.minH"])
const withoutMinimums = (bound: unknown) =>
  Object.fromEntries(
    Object.entries((bound ?? {}) as Readonly<Record<string, string>>).filter(([field]) => !minimums.has(field)),
  )

const holdsMinimum = (sizing: unknown): sizing is Props["sizing"] =>
  typeof sizing === "object" && sizing !== null && ("minW" in sizing || "minH" in sizing)

const withoutMinimum = ({ minW: _w, minH: _h, ...free }: Props["sizing"]) => free

export function freedSizing(fold: Doom, writes: readonly Write[]): readonly Write[] {
  const last = (node: NodeId, prop: WriteKey) => writes.findLast((write) => write.node === node && write.prop === prop)
  const unlinked = new Set(
    writes.flatMap((write) =>
      write.prop === "origin" && last(write.node, "origin")?.value === null ? [write.node] : [],
    ),
  )
  const freed = [...unlinked].flatMap((node): Write[] => {
    const [sizing, tied] = [propOf(fold.nodes.get(node), "sizing"), propOf(fold.nodes.get(node), "bound") ?? {}]
    const kept = withoutMinimums(tied)
    return [
      ...(last(node, "sizing") === undefined && holdsMinimum(sizing)
        ? [{ node, prop: "sizing", value: withoutMinimum(sizing) } satisfies Write]
        : []),
      ...(last(node, "bound") === undefined && Object.keys(kept).length !== Object.keys(tied).length
        ? [{ node, prop: "bound", value: kept } satisfies Write]
        : []),
    ]
  })
  const freeing = (write: Write) =>
    unlinked.has(write.node) &&
    ((write.prop === "sizing" && holdsMinimum(write.value)) ||
      (write.prop === "bound" &&
        Object.keys(withoutMinimums(write.value)).length !== Object.keys(write.value ?? {}).length))
  if (freed.length === 0 && !writes.some(freeing)) return writes
  const kept = writes.map((write) =>
    !freeing(write)
      ? write
      : {
          ...write,
          value:
            write.prop === "sizing" ? withoutMinimum(write.value as Props["sizing"]) : withoutMinimums(write.value),
        },
  )
  return [...freed, ...kept]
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

type Fields = Readonly<Record<string, unknown>>

function changedKeys(was: Fields, now: Fields): readonly string[] {
  const differs = (key: string) => {
    if (key !== "paras") return !sameValue(was[key], now[key])
    const [held, given] = [(was.paras ?? []) as readonly unknown[], (now.paras ?? []) as readonly unknown[]]
    return given.some((para, at) => !sameValue(para, held[at] ?? held.at(-1)))
  }
  const changed = [...new Set([...Object.keys(was), ...Object.keys(now)])].filter(differs)
  return changed.includes("chars") ? [...new Set([...changed, "spans"])] : changed
}

function fieldsWritten(node: Node, write: Write, prop: FieldProp): readonly string[] {
  const was = propOf(node, prop) as unknown
  if (!markedInside.has(prop)) return sameValue(was ?? null, write.value ?? null) ? [] : [prop]
  return changedKeys((was ?? {}) as Fields, (write.value ?? {}) as Fields)
    .map((key) => `${prop}.${key}`)
    .filter((field) => handFields().has(field))
}

export function handWrites(fold: Doom, writes: readonly Write[]): readonly Write[] {
  const redrawn = new Set(
    writes.flatMap((write) => (write.prop === "origin" && write.value !== null ? [write.node] : [])),
  )
  const created = new Set(writes.flatMap((write) => (write.prop === "type" ? [write.node] : [])))
  const unlinked = new Set(
    writes.flatMap((write) => (write.prop === "origin" && write.value === null ? [write.node] : [])),
  )
  const told = new Set(
    writes.flatMap((write) => (cellOf(write.prop).kind === "mark" ? [`${write.node}/${write.prop}`] : [])),
  )
  const before: Up = (id) => parentOf(fold.nodes.get(id))?.id
  const marks = new Map<string, Write>()
  for (const write of writes) {
    const node = fold.nodes.get(write.node)
    const cell = cellOf(write.prop)
    if (node === undefined || created.has(write.node) || unlinked.has(write.node) || cell.kind !== "field") continue
    const roots = rootsHolding(fold, write.node, before)
    if (roots.length === 0 || roots.some((root) => redrawn.has(root))) continue
    if (!keptByHand(cell.prop, roots[0] === write.node)) continue
    for (const field of fieldsWritten(node, write, cell.prop)) {
      const prop = handWriteKey(field)
      const cell = `${write.node}/${prop}`
      if (!told.has(cell)) marks.set(cell, { node: write.node, prop, value: true })
    }
  }
  return [...marks.values()]
}
