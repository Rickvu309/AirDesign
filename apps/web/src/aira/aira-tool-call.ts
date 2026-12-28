import { catalog, person, projectTools, type AgentOp, type ToolAnswer, type ToolCall } from "@airdesign/catalog"
import { readFontIssue, stringList, toolAnswer, type FontIssue } from "@/aira/aira-answers"
import type { ToolState } from "@/aira/aira-chat"
import { sendTool } from "@/aira/aira-wire"

export type Called = {
  readonly answer: ToolAnswer
  readonly ok: boolean
  readonly run: string | undefined
  readonly stopped?: true
  readonly waits?: true
  readonly cut?: string
  readonly refusal?: string
  readonly bakedLayouts?: readonly string[] | undefined
  readonly fontIssue?: FontIssue
  readonly landed?: { readonly deck: string; readonly rev: number }
  readonly ask?: NonNullable<ReturnType<typeof person.ask>>
}

export const stateOf = ({ stopped, waits, ok }: Called): ToolState =>
  stopped === true ? "stopped" : waits === true ? "working" : ok ? "done" : "refused"

const tools = projectTools(catalog)
const opOf: ReadonlyMap<string, AgentOp> = new Map(tools.map((tool) => [tool.name, tool.op]))
export const stopTool = tools.find((tool) => tool.op === "stop_run")?.name ?? ""

function interruptedAnswer(call: ToolCall): ToolAnswer {
  return toolAnswer(
    call.id,
    changes(call)
      ? "The person stopped the run while this call was running. It may have landed: read the deck before relying on it."
      : "The person stopped the run while this call was running. Nothing changed.",
    false,
  )
}

function changes(call: ToolCall): boolean {
  return catalog[opOf.get(call.name) ?? "get_app_state"].kind === "command"
}

export function bringsRun(call: ToolCall): boolean {
  const op = opOf.get(call.name)
  return op !== "stop_run" && (op !== "undo_run" || call.input.redo === true)
}

export async function callTool(
  send: typeof fetch,
  rpc: number,
  call: ToolCall,
  signal: AbortSignal,
  once: string,
  pendingFonts: (() => readonly string[]) | undefined,
  said?: Parameters<typeof sendTool>[7],
  again = true,
): Promise<Called> {
  const sent = changes(call) ? once : undefined
  try {
    const outcome = await sendTool(
      send,
      rpc,
      call.name,
      call.input,
      signal,
      sent,
      sent === undefined ? [] : pendingFonts?.(),
      said,
    )
    const run = outcome.fields?.runId
    const edited = outcome.ok && changes(call) && typeof run === "string"
    const answer = toolAnswer(call.id, outcome.text, outcome.ok, outcome.screenshots)
    const refusal = outcome.fields?.refusal
    if (outcome.ok || typeof refusal !== "string") {
      const bakedLayouts = stringList(outcome.fields?.bakedLayouts)
      const { deck, rev } = outcome.fields ?? {}
      const landed = edited && typeof deck === "string" && typeof rev === "number" ? { landed: { deck, rev } } : {}
      return { answer, ok: outcome.ok, run: edited ? run : undefined, bakedLayouts, ...landed }
    }
    const ask = refusal === "person" ? person.ask(outcome.fields?.ask) : undefined
    if (ask !== undefined) return { answer, ok: false, run: undefined, refusal, ask }
    const fontIssue = refusal === "fonts" ? readFontIssue(outcome.fields) : undefined
    return { answer, ok: false, run: undefined, refusal, ...(fontIssue === undefined ? {} : { fontIssue }) }
  } catch {
    if (signal.aborted) {
      const stopped = { answer: interruptedAnswer(call), ok: false, run: undefined, stopped: true } as const
      return sent === undefined ? stopped : { ...stopped, cut: sent }
    }
    if (sent !== undefined && again) return callTool(send, rpc, call, signal, once, pendingFonts, said, false)
    const lost =
      sent === undefined
        ? "The call did not reach the server. Nothing landed."
        : "The call did not reach the server, or its answer was lost. Read the deck before sending it again."
    return { answer: toolAnswer(call.id, lost, false), ok: false, run: undefined, refusal: "unreached" }
  }
}

async function closeRuns(
  send: typeof fetch,
  deck: string,
  runs: readonly string[],
  rpc: number,
): Promise<number | undefined> {
  let rev: number | undefined
  for (const [index, runId] of runs.entries()) {
    try {
      const { fields } = await sendTool(send, rpc + index, stopTool, { deck, runId })
      if (typeof fields?.rev === "number") rev = fields.rev
    } catch {
      continue
    }
  }
  return rev
}

type Left = { readonly run: string; readonly deck: string }

export async function closeAll(
  send: typeof fetch,
  deck: string,
  open: readonly string[],
  others: readonly Left[],
  rpc: number,
  left: (told: { readonly run: string; readonly rev: number }) => void,
): Promise<void> {
  await closeRuns(send, deck, open, rpc)
  for (const [at, other] of others.entries()) {
    const rev = await closeRuns(send, other.deck, [other.run], rpc + open.length + at)
    if (rev !== undefined) left({ run: other.run, rev })
  }
}
