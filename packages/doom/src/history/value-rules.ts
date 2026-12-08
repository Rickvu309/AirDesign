import type { Node, NodeId, Refusal } from "../model/index.js"
import { type DeckValues, fitsDeckValues, propOf, refuse, valueOf, withDeckValue } from "../model/index.js"

export function valuesAfter(
  deck: Node,
  key: Parameters<typeof valueOf>[0],
  value: unknown,
  door: boolean,
  id: NodeId,
): DeckValues | null | Refusal {
  if (!door || deck.type !== "deck") return refuse("shape", id, key)
  const values = withDeckValue(propOf(deck, "values"), valueOf(key), value as DeckValues[string] | null)
  return fitsDeckValues(values) ? (values ?? null) : refuse("limit", id, key)
}
