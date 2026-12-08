import type { Doom, Landed, Node } from "../model/doom.js"
import { deckNode, onDeck, parentOf } from "../model/doom-walk.js"
import type { NodeId } from "../model/ids.js"

export type Counts = { readonly elements: number; readonly slides: number }

export const noChange: Counts = { elements: 0, slides: 0 }

const livesAsElement = (nodes: ReadonlyMap<NodeId, Node>, id: NodeId) =>
  nodes.get(id)?.type !== "deck" && onDeck(nodes, id)

function movesWith(doom: Doom, root: NodeId, moved: ReadonlySet<NodeId>): number {
  const held = [root]
  for (let at = 0; at < held.length; at += 1)
    for (const child of doom.children.get(held[at]!) ?? []) if (!moved.has(child)) held.push(child)
  return held.length
}

function livesAsSlide(nodes: ReadonlyMap<NodeId, Node>, node: Node | undefined): boolean {
  if (node === undefined || node.type !== "slide") return false
  const parent = parentOf(node)
  const row = parent == null ? undefined : nodes.get(parent.id)
  return row !== undefined && parentOf(row) !== null && (row as { hidden?: boolean }).hidden !== true
}

const counted = new WeakMap<Doom, Counts>()

export function countsOf(doom: Doom): Counts {
  const known = counted.get(doom)
  if (known !== undefined) return known
  let elements = 0
  let slides = 0
  for (const node of doom.nodes.values()) {
    if (livesAsElement(doom.nodes, node.id)) elements += 1
    if (livesAsSlide(doom.nodes, node)) slides += 1
  }
  const counts = { elements, slides }
  counted.set(doom, counts)
  return counts
}

export const hasDeck = (doom: Doom): boolean => deckNode(doom) !== undefined

export function countDelta(
  work: {
    readonly nodes: ReadonlyMap<NodeId, Node>
    readonly children: ReadonlyMap<NodeId, readonly NodeId[]>
    readonly regrouped: boolean
  },
  doom: Doom,
  landed: Landed,
): Counts {
  if (!work.regrouped) return noChange
  let elements = 0
  const moved = new Set(landed.writes.flatMap((each) => (each.prop === "parent" ? [each.node] : [])))
  for (const id of moved) {
    const change = Number(livesAsElement(work.nodes, id)) - Number(livesAsElement(doom.nodes, id))
    if (change !== 0) elements += change * movesWith(doom, id, moved)
  }
  const slides = new Set<NodeId>()
  for (const id of new Set(landed.writes.map((each) => each.node))) {
    const before = doom.nodes.get(id)
    const after = work.nodes.get(id)
    if (before?.type === "slide" || after?.type === "slide") slides.add(id)
    if (after?.type === "slideRow")
      for (const slide of [...(doom.children.get(id) ?? []), ...(work.children.get(id) ?? [])]) slides.add(slide)
  }
  let slideChange = 0
  for (const id of slides)
    slideChange +=
      Number(livesAsSlide(work.nodes, work.nodes.get(id))) - Number(livesAsSlide(doom.nodes, doom.nodes.get(id)))
  return { elements, slides: slideChange }
}

export function carryCounts(before: Doom, after: Doom, delta: Counts): void {
  const was = counted.get(before)
  if (was !== undefined)
    counted.set(after, { elements: was.elements + delta.elements, slides: was.slides + delta.slides })
}
