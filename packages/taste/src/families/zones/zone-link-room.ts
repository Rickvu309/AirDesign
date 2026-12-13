import { type CardText, protocolWord } from "../labels/index.js"
import type { Kit } from "../../parts/index.js"
import type { Cable } from "./zone-links.js"

export function linkLabel(says: string | undefined, over: string, cards: CardText) {
  const action = says?.trim()
  const protocol = over.trim()
  if (!action) return protocol
  if (!protocol) return action
  if (cards === "symbol") return `${action}\n${protocol}`
  if (cards === "service") return `${action} via ${protocol}`
  return `${action} ${protocolWord(protocol, cards)}`
}

export function linkRoom(cables: readonly Cable[], step: number, kit: Kit, headRoom = 0) {
  let long = 0
  const labels = new Map<number, number>()
  for (const { start, end, label } of cables) {
    if (Math.abs(start - end) !== 1) {
      long += 1
      continue
    }
    const rank = Math.min(start, end)
    const width = Math.ceil(kit.labelSize(label, "caption").w) + step + headRoom
    labels.set(rank, Math.max(width, labels.get(rank) ?? 0))
  }
  return { labels, top: long === 0 ? 0 : step * (long + 1) }
}
