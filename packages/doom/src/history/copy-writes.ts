import type { Doom, Write } from "../model/index.js"
import { deckNode, namedDefinition, propOf, sameValue } from "../model/index.js"
import type { End, Geometry } from "../model/index.js"
import type { NodeId } from "../model/index.js"
import { type OrderKey, orderKeyBetween } from "../model/index.js"
import { amongLayers, type Props } from "../model/index.js"
import { type Keyed, shiftWrite, siblingKeys } from "../model/index.js"
import { propWrites } from "./doom-tree.js"
import { withMaterials } from "./film-copy.js"

type Slot = NonNullable<Props["parent"]>
type Mint = (source: NodeId) => NodeId

const skipped = new Set(["id", "rev", "type", "parent"])

export type Copies = {
  readonly writes: readonly Write[]
  readonly roots: readonly NodeId[]
  readonly made: ReadonlyMap<NodeId, NodeId>
}

export type Clipboard = {
  readonly view: Doom
  readonly roots: readonly NodeId[]
  readonly sameFile?: boolean
}

export type Placement = { readonly root: NodeId; readonly slot: Slot }

const slotOf = (view: Doom, id: NodeId): Slot | null => {
  const node = view.nodes.get(id)
  return node === undefined ? null : (propOf(node, "parent") ?? null)
}

const siblingsOf = (view: Doom, parent: NodeId): readonly NodeId[] => view.children.get(parent) ?? []

function remapped(end: End, map: Renamed): End {
  return "node" in end ? { ...end, node: map.get(end.node) ?? end.node } : end
}

function copyTree(view: Doom, root: NodeId, slot: Slot, mint: Mint, map: Map<NodeId, NodeId>, writes: Write[]): void {
  const waiting = [{ from: root, slot }]
  for (let step = waiting.pop(); step !== undefined; step = waiting.pop()) {
    const node = view.nodes.get(step.from)
    if (node === undefined) continue
    const id = mint(step.from)
    map.set(step.from, id)
    writes.push({ node: id, prop: "type", value: node.type }, { node: id, prop: "parent", value: step.slot })
    writes.push(...propWrites(id, Object.fromEntries(Object.entries(node).filter(([key]) => !skipped.has(key)))))
    const kids = siblingsOf(view, step.from).flatMap((child) => {
      const at = slotOf(view, child)?.at
      return at === undefined ? [] : [{ from: child, slot: { id, at } }]
    })
    for (let kid = kids.length - 1; kid >= 0; kid -= 1) waiting.push(kids[kid]!)
  }
}

type Renamed = Pick<ReadonlyMap<NodeId, NodeId>, "get">

export function remappedValue(prop: string, value: unknown, map: Renamed): unknown {
  if (prop === "motion" || prop === "timing") return amongLayers(value, (id) => map.get(id) ?? id)
  const line = value as Geometry
  if (prop !== "geometry" || line.kind !== "line") return value
  return { ...line, start: remapped(line.start, map), end: remapped(line.end, map) }
}

function withRemappedLines(writes: readonly Write[], map: Renamed): readonly Write[] {
  return writes.map((write) => {
    const value = remappedValue(write.prop, write.value, map)
    return value === write.value ? write : { ...write, value }
  })
}

export function copiesOf(view: Doom, placements: readonly Placement[], mint: Mint, away = false): Copies {
  const map = new Map<NodeId, NodeId>()
  const writes: Write[] = []
  for (const { root, slot } of placements) copyTree(view, root, slot, mint, map, writes)
  return {
    writes: withRemappedLines(writes, away ? { get: (id) => map.get(id) ?? mint(id) } : map),
    roots: placements.flatMap(({ root }) => map.get(root) ?? []),
    made: map,
  }
}

export function copiedMove(copies: Copies, moves: readonly Write[]): readonly Write[] {
  return [
    ...copies.writes,
    ...moves.flatMap((write) => {
      const copy = copies.made.get(write.node)
      return copy === undefined ? [] : [{ ...write, node: copy }]
    }),
  ]
}

type Sibling = Keyed & { readonly copyOf?: NodeId }

function retie(
  list: Sibling[],
  index: number,
  shifted: readonly Keyed[],
  slot: Slot,
  moved: Map<NodeId, Slot>,
  copySlots: Map<NodeId, Slot>,
): void {
  let start = -1
  for (let place = 0; place < list.length; place += 1) {
    const covers = place <= index && index < place + shifted.length
    if (!covers || !shifted.every((each, offset) => list[place + offset]?.id === each.id)) continue
    start = place
  }
  if (start < 0) return
  shifted.forEach((shift, offset) => {
    const entry = list[start + offset]!
    list[start + offset] = { ...entry, at: shift.at }
    if (entry.copyOf === undefined) moved.set(entry.id, { id: slot.id, at: shift.at })
    else copySlots.set(entry.copyOf, { id: slot.id, at: shift.at })
  })
}

export function duplicateWrites(view: Doom, ids: readonly NodeId[], mint: Mint): Copies {
  const lists = new Map<NodeId, Sibling[]>()
  const copySlots = new Map<NodeId, Slot>()
  const moved = new Map<NodeId, Slot>()
  for (const root of ids) {
    const slot = slotOf(view, root)
    if (slot === null || copySlots.has(root)) continue
    const list =
      lists.get(slot.id) ??
      siblingsOf(view, slot.id).flatMap((id): Sibling[] => {
        const at = slotOf(view, id)?.at
        return at === undefined ? [] : [{ id, at }]
      })
    lists.set(slot.id, list)
    const index = list.findIndex((each) => each.id === root && each.copyOf === undefined) + 1
    const { keys, shifted } = siblingKeys(list, index, 1)
    retie(list, index, shifted, slot, moved, copySlots)
    list.splice(index, 0, { id: root, at: keys[0]!, copyOf: root })
    copySlots.set(root, { id: slot.id, at: keys[0]! })
  }
  const copies = copiesOf(
    view,
    [...copySlots].map(([root, slot]) => ({ root, slot })),
    mint,
  )
  return {
    ...copies,
    writes: [...copies.writes, ...[...moved].map(([node, value]) => shiftWrite(view, node, value.id, value.at))],
  }
}

export function pasteWrites(clipboard: Clipboard, into: Doom, parent: NodeId, mint: Mint): Copies {
  const siblings = siblingsOf(into, parent)
  const last = siblings[siblings.length - 1]
  let after: OrderKey | null = last === undefined ? null : (slotOf(into, last)?.at ?? null)
  const placements = clipboard.roots.map((root) => {
    after = orderKeyBetween(after, null)
    return { root, slot: { id: parent, at: after } }
  })
  const away = clipboard.sameFile === false
  const copies = withMaterials(clipboard, into, parent, copiesOf(clipboard.view, placements, mint, away), (placement) =>
    copiesOf(clipboard.view, [placement], mint, away),
  )
  const held = propOf(deckNode(into), "definitions")
  const given = propOf(deckNode(clipboard.view), "definitions")
  const travels = (write: Write) => {
    const entry = write.prop === "origin" ? namedDefinition(write.value as Props["origin"]) : undefined
    if (entry === undefined) return true
    const there = held?.[entry]
    return there !== undefined && (given?.[entry] === undefined || sameValue(given[entry], there))
  }
  return copies.writes.every(travels) ? copies : { ...copies, writes: copies.writes.filter(travels) }
}
