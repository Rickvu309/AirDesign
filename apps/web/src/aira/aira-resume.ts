import type { ModelMessage, RunRow } from "@airdesign/catalog"
import { retryAira, type AiraChat, type AiraExchange, type AskOptions } from "@/aira/aira-loop"
import { userMessage } from "@/aira/aira-context"
import { closedSources } from "@/aira/aira-history"
import { unfinished } from "@/aira/aira-run"

export function resumableRun(exchange: AiraExchange | undefined) {
  if (exchange?.run === undefined) return undefined
  const { run } = exchange
  const interrupted =
    (exchange.end === "stopped" && exchange.pageClosed === true) ||
    exchange.end === "connection-lost" ||
    exchange.end === "overloaded"
  if (!interrupted) return undefined
  const [next, ...rest] = run.rows.filter(unfinished)
  return next === undefined ? undefined : { run, next, left: 1 + rest.length }
}

function continuationMessage(next: RunRow): string {
  return [
    "Continue the existing Run. Inspect the saved deck before making changes. An edit may have landed even if its reply was lost.",
    "Keep finished rows and their slides unchanged. Leave rows marked left alone. Reuse and finish any slide already started for an unfinished row.",
    `Start with the first unfinished row, ${JSON.stringify(next.key)}. Check each remaining slide against its row as you finish it.`,
  ].join("\n")
}

export function resumeAira(start: AiraChat, options: AskOptions): Promise<AiraChat> {
  const exchange = start.exchanges.at(-1)
  const resume = resumableRun(exchange)
  if (exchange === undefined || resume === undefined) return Promise.resolve(start)
  const history: readonly ModelMessage[] =
    start.history.length > 0
      ? start.history
      : [
          userMessage([], { text: exchange.asked || closedSources, target: exchange.target }),
          { role: "assistant", content: [{ type: "text", text: "I saved the slide plan." }] },
        ]
  return retryAira({ ...start, history }, options, continuationMessage(resume.next))
}
