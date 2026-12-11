import type { Node, NodeId, Refusal } from "../model/index.js"
import { type DeckValues, fitsDeckValues, propOf, refuse, valueWriteKey, withDeckValue } from "../model/index.js"

export function valuesAfter(deck: Node, name: string, value: unknown, id: NodeId): DeckValues | null | Refusal {
  const key = valueWriteKey(name)
  if (deck.type !== "deck") return refuse("shape", id, key)
  const values = withDeckValue(propOf(deck, "values"), name, value as DeckValues[string] | null)
  return fitsDeckValues(values) ? (values ?? null) : refuse("limit", id, key)
}
