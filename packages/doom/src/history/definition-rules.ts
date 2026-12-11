import type { Doom, Landed, Node, NodeId, Refusal, Rev, Write } from "../model/index.js"
import {
  type DeckDefinitions,
  type Props,
  cellOf,
  definitionWriteKey,
  descendantsOf,
  fitsDefinitions,
  isDeckBlock,
  deckNode,
  namedDefinition,
  onDeck,
  withDefinition,
  propOf,
  refuse,
  sameValue,
} from "../model/index.js"

const definitionsOf = (node: Node | undefined): DeckDefinitions | undefined =>
  node?.type === "deck" ? propOf(node, "definitions") : undefined

export function definitionWriteRefusal(deck: Node, entry: string, value: unknown, id: NodeId): Refusal | undefined {
  const key = definitionWriteKey(entry)
  if (deck.type !== "deck") return refuse("shape", id, key)
  const held = definitionsOf(deck)?.[entry]
  if (value !== null && held !== undefined && !sameValue(held, value)) return refuse("stale", id, key)
  return undefined
}

export function namesDefinition(nodes: ReadonlyMap<NodeId, Node>, entry: string): boolean {
  for (const node of nodes.values())
    if (namedDefinition(propOf(node, "origin")) === entry && onDeck(nodes, node.id)) return true
  return false
}

export function namingMissing(
  after: Doom,
  before: Doom,
  held: DeckDefinitions | undefined,
  writes: readonly Write[],
): readonly NodeId[] {
  const back = writes.flatMap(({ node, prop, value }) =>
    prop === "parent" && value !== null && !onDeck(before.nodes, node) && onDeck(after.nodes, node)
      ? [node, ...descendantsOf(after, node).map(({ id }) => id)]
      : [],
  )
  const named = new Set([...writes.flatMap(({ node, prop }) => (prop === "origin" ? [node] : [])), ...back])
  return [...named].filter((id) => {
    const entry = namedDefinition(propOf(after.nodes.get(id), "origin"))
    return entry !== undefined && held?.[entry] === undefined
  })
}

export function definitionsRefusal(
  nodes: ReadonlyMap<NodeId, Node>,
  deck: Node | undefined,
  writes: readonly Write[],
): Refusal | undefined {
  const held = definitionsOf(deck)
  let defined = false
  for (const write of writes) {
    defined ||= cellOf(write.prop).kind === "definition"
    if (write.prop !== "origin") continue
    const origin = propOf(nodes.get(write.node), "origin")
    if (origin?.v !== undefined && !isDeckBlock(origin.block)) return refuse("shape", write.node, "origin")
    const entry = namedDefinition(origin)
    if (entry !== undefined && held?.[entry] === undefined) return refuse("missing", write.node, "origin")
  }
  return defined && deck !== undefined && !fitsDefinitions(held) ? refuse("limit", deck.id, "definitions") : undefined
}

export function pinnedSince(
  now: Doom,
  edits: readonly Pick<Landed, "writes">[],
  mine: (at: Rev) => boolean,
): ReadonlySet<NodeId> {
  const held = new Set<NodeId>()
  for (const edit of edits)
    for (const write of edit.writes) {
      if (write.prop !== "origin" || held.has(write.node)) continue
      const named =
        namedDefinition((write.value as Props["origin"] | null) ?? undefined) ??
        namedDefinition(propOf(now.nodes.get(write.node), "origin"))
      const writer = now.revs.get(write.node)?.get("origin")
      if (named === undefined || writer === undefined || mine(writer)) continue
      for (const each of [write.node, ...descendantsOf(now, write.node).map(({ id }) => id)]) held.add(each)
    }
  return held
}

export function settledDefinitions(before: Doom, after: Doom, writes: readonly Write[]) {
  const was = propOf(deckNode(before), "definitions")
  let held = propOf(deckNode(after), "definitions")
  for (const { prop, value } of writes) {
    const cell = cellOf(prop)
    if (cell.kind !== "definition" || value !== null) continue
    const entry = cell.entry
    const kept = was?.[entry]
    if (kept === undefined || held?.[entry] !== undefined || !namesDefinition(after.nodes, entry)) continue
    held = withDefinition(held, entry, kept)
  }
  return { held, unlinked: namingMissing(after, before, held, writes) }
}
