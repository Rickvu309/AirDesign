import { type CardText, protocolWord } from "../labels/index.js"

export function linkLabel(says: string | undefined, over: string, cards: CardText) {
  const action = says?.trim()
  const protocol = over.trim()
  if (!action) return protocol
  if (!protocol) return action
  if (cards === "symbol") return `${action}\n${protocol}`
  if (cards === "service") return `${action} via ${protocol}`
  return `${action} ${protocolWord(protocol, cards)}`
}
