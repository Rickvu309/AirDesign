import type { NodeId } from "./ids.js"
import { ownsArt } from "./kinds.js"
import type { PropName, Props } from "./props.js"
import type { Box, LayoutBox } from "./resolved.js"
import type { Node, Doom } from "./doom.js"

export type { Box }

export const zeroBox: Box = { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false }

export function propOf<K extends PropName>(node: Node | undefined, key: K): Props[K] | undefined {
  return (node as Partial<Props> | undefined)?.[key]
}

export const parentOf = (node: Node | undefined): Props["parent"] | undefined => propOf(node, "parent")

export const isLive = (node: Node | undefined): node is Node => node !== undefined && parentOf(node) !== null

export function childrenOf(doom: Doom, id: NodeId): readonly Node[] {
  return (doom.children.get(id) ?? []).flatMap((child) => {
    const node = doom.nodes.get(child)
    return isLive(node) ? [node] : []
  })
}

const deckIds = new WeakMap<ReadonlyMap<NodeId, Node>, NodeId>()

export function deckNode(doom: Doom): Extract<Node, { readonly type: "deck" }> | undefined {
  const known = deckIds.get(doom.nodes)
  const found = known === undefined ? undefined : doom.nodes.get(known)
  if (found?.type === "deck") return found
  for (const node of doom.nodes.values())
    if (node.type === "deck") {
      deckIds.set(doom.nodes, node.id)
      return node
    }
  return undefined
}

export function carryDeck(from: Doom, to: ReadonlyMap<NodeId, Node>): void {
  const deck = deckNode(from)
  if (deck !== undefined) deckIds.set(to, deck.id)
}

export function* upFrom(nodes: ReadonlyMap<NodeId, Node>, id: NodeId): Iterable<Node> {
  let at = nodes.get(id)
  for (let hops = 0; at !== undefined && hops <= nodes.size; hops += 1) {
    yield at
    const parent = parentOf(at)
    at = parent == null ? undefined : nodes.get(parent.id)
  }
}

function placeOrder(first: string, left: NodeId, second: string, right: NodeId): number {
  if (first !== second) return first < second ? -1 : 1
  return left === right ? 0 : left < right ? -1 : 1
}

export function siblingOrder(nodes: ReadonlyMap<NodeId, Node>): (left: NodeId, right: NodeId) => number {
  return (left, right) =>
    placeOrder(parentOf(nodes.get(left))?.at ?? "", left, parentOf(nodes.get(right))?.at ?? "", right)
}

export type Slot = { readonly at: string; readonly id: NodeId }

export const slotOrder = (left: Slot, right: Slot): number => placeOrder(left.at, left.id, right.at, right.id)

export function rowsOf(doom: Doom, hidden: boolean): readonly Node[] {
  const deck = deckNode(doom)
  if (deck === undefined) return []
  return childrenOf(doom, deck.id).filter(
    (row) => row.type === "slideRow" && (propOf(row, "hidden") === true) === hidden,
  )
}

export const slidesOf = (doom: Doom): readonly Node[] => rowsOf(doom, false).flatMap((row) => childrenOf(doom, row.id))

export function slideRowAt(doom: Doom, end: "first" | "last"): NodeId | undefined {
  const slides = slidesOf(doom)
  const slide = end === "first" ? slides[0] : slides.at(-1)
  const row = parentOf(slide)?.id
  if (row !== undefined) return row
  const rows = rowsOf(doom, false)
  return (end === "first" ? rows[0] : rows.at(-1))?.id
}

export function slideOf(doom: Doom, id: NodeId): NodeId | undefined {
  let at: Node | undefined = doom.nodes.get(id)
  for (let hops = 0; at !== undefined && hops <= doom.nodes.size; hops += 1) {
    if (at.type === "slide") return at.id
    const parent = parentOf(at)
    at = parent == null ? undefined : doom.nodes.get(parent.id)
  }
  return undefined
}

export function onDeck(nodes: ReadonlyMap<NodeId, Node>, id: NodeId): boolean {
  let at = nodes.get(id)
  for (let hops = 0; at !== undefined && hops <= nodes.size; hops += 1) {
    if (at.type === "deck") return true
    const parent = parentOf(at)
    at = parent == null ? undefined : nodes.get(parent.id)
  }
  return false
}

export function deepestLayer(doom: Doom): number {
  let deepest = 0
  for (const slide of slidesOf(doom)) {
    let level = childrenOf(doom, slide.id)
    for (let depth = 1; level.length > 0; depth += 1) {
      deepest = Math.max(deepest, depth)
      level = level.flatMap((node) => childrenOf(doom, node.id))
    }
  }
  return deepest
}

export function walkDown(doom: Doom, id: NodeId, enter: (node: Node) => boolean): void {
  const waiting = [...childrenOf(doom, id)].reverse()
  for (let node = waiting.pop(); node !== undefined; node = waiting.pop()) {
    if (!enter(node)) continue
    const kids = childrenOf(doom, node.id)
    for (let at = kids.length - 1; at >= 0; at -= 1) waiting.push(kids[at]!)
  }
}

export function descendantsOf(doom: Doom, id: NodeId): readonly Node[] {
  const found: Node[] = []
  const waiting = [...childrenOf(doom, id)].reverse()
  for (let node = waiting.pop(); node !== undefined; node = waiting.pop()) {
    found.push(node)
    const kids = childrenOf(doom, node.id)
    for (let at = kids.length - 1; at >= 0; at -= 1) waiting.push(kids[at]!)
  }
  return found
}

export function boxOf(node: Node, boxes?: ReadonlyMap<NodeId, LayoutBox>): LayoutBox {
  return boxes?.get(node.id) ?? propOf(node, "box") ?? zeroBox
}

export const isLaidOut = (node: Node): boolean => {
  const mode = propOf(node, "layout")?.mode
  return mode === "row" || mode === "column" || mode === "grid" || mode === "plot" || mode === "graph"
}

export function lockedIn(doom: Doom, id: NodeId): boolean {
  for (let at = doom.nodes.get(id), hops = 0; at !== undefined && hops <= doom.nodes.size; hops += 1) {
    if (propOf(at, "locked") === true) return true
    const parent = parentOf(at)
    at = parent == null ? undefined : doom.nodes.get(parent.id)
  }
  return false
}

export function flows(doom: Doom, id: NodeId): boolean {
  const node = doom.nodes.get(id)
  const parent = parentOf(node)
  const holder = parent == null ? undefined : doom.nodes.get(parent.id)
  return holder !== undefined && holder.type === "frame" && isLaidOut(holder) && propOf(node, "absolute") !== true
}

export function holdsText(doom: Doom, id: NodeId): boolean {
  const node = doom.nodes.get(id)
  return node?.type === "shape" && !ownsArt(propOf(node, "geometry"))
}
