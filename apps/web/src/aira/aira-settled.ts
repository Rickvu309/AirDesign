import type { AiraChat, AiraExchange } from "./aira-loop"

export function settledByRuns(exchange: AiraExchange, undoneRun: (run: string) => boolean | undefined): AiraExchange {
  if ((exchange.end !== "done" && exchange.end !== "undone") || exchange.runs.length === 0) return exchange
  const states = exchange.runs.map(undoneRun)
  if (states.some((state) => state === undefined)) return exchange
  const undone = states.every((state) => state === true)
  if (undone === (exchange.end === "undone")) return exchange
  const {
    undoRefused: _refused,
    undoFailed: _failed,
    kept: _kept,
    later: _later,
    left: _left,
    waiting: _waiting,
    ...settled
  } = exchange
  return undone ? { ...settled, end: "undone" } : { ...settled, end: "done" }
}

export const settledChat = (chat: AiraChat, undoneRun: (run: string) => boolean | undefined): AiraChat => ({
  ...chat,
  exchanges: chat.exchanges.map((each) => settledByRuns(each, undoneRun)),
})
