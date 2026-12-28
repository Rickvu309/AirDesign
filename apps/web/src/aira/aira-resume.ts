import { airaTextCap, type ModelMessage, type RunRow } from "@airdesign/catalog"
import type { Product } from "@airdesign/doom"
import { opened, retryAira, type AiraChat, type AiraExchange, type AskOptions } from "@/aira/aira-loop"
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

export const filmPaused = (product: Product, exchange: AiraExchange | undefined): boolean =>
  product === "motion" &&
  resumableRun(exchange) === undefined &&
  ((exchange?.end === "stopped" && exchange.pageClosed === true) || exchange?.end === "connection-lost")

const filmContinuation =
  "Your reply was cut off before you were done, and the person is back. Look at the film as it is now. Keep every shot that is in it, and make only what is still missing of what was asked."

function saidSoFar(exchange: AiraExchange): string {
  const words = exchange.steps.flatMap((step) => (step.kind === "text" ? [step.text] : [])).join("\n\n")
  return words === "" ? "I started." : words
}

const addedNoted = "I'll take that in too."

const textsOf = ({ content }: ModelMessage): readonly string[] =>
  typeof content === "string" ? [content] : content.flatMap((block) => (block.type === "text" ? [block.text] : []))

function withAdded(start: AiraChat, { steps }: AiraExchange): AiraChat {
  const known = new Set(start.history.slice(start.requestAt ?? 0).flatMap(textsOf))
  return steps.reduce<AiraChat>((chat, step) => {
    if (step.kind !== "added" || known.has(step.text)) return chat
    const history: readonly ModelMessage[] = [
      ...chat.history,
      userMessage(chat.answers, step),
      { role: "assistant", content: [{ type: "text", text: addedNoted }] },
    ]
    return { ...chat, history, answers: [] }
  }, start)
}

function askedAgain({ asked, files }: AiraExchange, sources: AiraChat["openingSources"]): string {
  const lost = (files ?? []).length > 0 && sources === undefined
  return [lost || asked === "" ? closedSources : "", asked]
    .filter((text) => text !== "")
    .join("\n\n")
    .slice(0, airaTextCap)
}

function resumeFilm(start: AiraChat, exchange: AiraExchange, options: AskOptions): Promise<AiraChat> {
  if (start.history.length > (start.requestAt ?? 0))
    return retryAira(withAdded(start, exchange), options, filmContinuation)
  const asked = { text: askedAgain(exchange, start.openingSources), target: exchange.target }
  const history: readonly ModelMessage[] = [
    ...start.history,
    opened(start, userMessage(start.answers, asked), options.product),
    { role: "assistant", content: [{ type: "text", text: saidSoFar(exchange) }] },
  ]
  return retryAira(withAdded({ ...start, history, answers: [] }, exchange), options, filmContinuation)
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
  if (exchange !== undefined && filmPaused(options.product, exchange)) return resumeFilm(start, exchange, options)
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
