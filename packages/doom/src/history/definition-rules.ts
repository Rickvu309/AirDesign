import type { Node, NodeId, Refusal, Write } from "../model/index.js"
import {
  type DeckDefinitions,
  entryOf,
  fitsDefinitions,
  isDefinitionWriteKey,
  namedDefinition,
  propOf,
  refuse,
  sameValue,
} from "../model/index.js"

export const definitionsOf = (node: Node | undefined): DeckDefinitions | undefined =>
  node?.type === "deck" ? propOf(node, "definitions") : undefined

export function definitionWriteRefusal(
  deck: Node,
  key: string,
  value: unknown,
  defines: boolean,
  id: NodeId,
): Refusal | undefined {
  if (!defines || deck.type !== "deck") return refuse("shape", id, key as never)
  const held = definitionsOf(deck)?.[entryOf(key as never)]
  if (value !== null && held !== undefined && !sameValue(held, value)) return refuse("stale", id, key as never)
  return undefined
}

export function namesDefinition(nodes: Iterable<Node>, entry: string): boolean {
  for (const node of nodes) if (namedDefinition(propOf(node, "origin")) === entry) return true
  return false
}

export function definitionsRefusal(
  nodes: ReadonlyMap<NodeId, Node>,
  deck: Node | undefined,
  writes: readonly Write[],
): Refusal | undefined {
  const held = definitionsOf(deck)
  let defined = false
  for (const write of writes) {
    defined ||= isDefinitionWriteKey(write.prop)
    if (write.prop !== "origin") continue
    const entry = namedDefinition(propOf(nodes.get(write.node), "origin"))
    if (entry !== undefined && held?.[entry] === undefined) return refuse("missing", write.node, "origin")
  }
  return defined && deck !== undefined && !fitsDefinitions(held) ? refuse("limit", deck.id, "definitions") : undefined
}
