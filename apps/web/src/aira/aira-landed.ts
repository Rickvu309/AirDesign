import type { AiraChat, AiraExchange } from "@/aira/aira-chat"
import { withRun } from "@/aira/aira-step"

export function continues(chat: AiraChat, before: AiraChat): boolean {
  return (
    chat.deck === before.deck &&
    before.exchanges.length <= chat.exchanges.length &&
    before.exchanges.every((exchange, index) => chat.exchanges[index]?.asked === exchange.asked)
  )
}

export function runsOf(exchange: AiraExchange | undefined): readonly string[] {
  return [...(exchange?.runs ?? []), ...(exchange?.others ?? []).map(({ run }) => run)]
}

export function landedIn(exchange: AiraExchange, before: AiraExchange | undefined): AiraExchange {
  const runs = (before?.runs ?? []).reduce(withRun, exchange.runs)
  const others = before?.others ?? exchange.others
  if (runs === exchange.runs && others === exchange.others) return exchange
  return { ...exchange, runs, ...(others === undefined ? {} : { others }) }
}
