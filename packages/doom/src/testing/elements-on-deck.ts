import type { Doom, NodeId } from "../index.js"

export function elementsOnDeck(doom: Doom): number {
  const held = new Map<NodeId, NodeId[]>()
  const decks: NodeId[] = []
  for (const node of doom.nodes.values()) {
    const parent = (node as { parent?: { id: NodeId } | null }).parent
    if (node.type === "deck") decks.push(node.id)
    else if (parent != null) {
      const siblings = held.get(parent.id) ?? []
      siblings.push(node.id)
      held.set(parent.id, siblings)
    }
  }
  const reached = decks.flatMap((deck) => held.get(deck) ?? [])
  for (let at = 0; at < reached.length; at += 1) reached.push(...(held.get(reached[at]!) ?? []))
  return reached.length
}
