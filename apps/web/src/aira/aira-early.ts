import { catalog, projectTools, type ReplyBlock, type ToolCall } from "@airdesign/catalog"
import type { AiraStep } from "@/aira/aira-chat"
import type { Called } from "@/aira/aira-tool-call"

export type Ran = { readonly called: Called; readonly once: string; readonly sent: ToolCall }

export const executeTool = projectTools(catalog).find((tool) => tool.op === "execute")?.name ?? ""

export function inOneRun(call: ToolCall, deck: string, run: string | undefined): ToolCall {
  const { runId, ...input } = call.input
  if (call.name !== executeTool || (runId !== undefined && runId !== "")) return call
  return { ...call, input: run === undefined || input.deck !== deck ? input : { ...input, runId: run } }
}

const leavesRun: ReadonlySet<string> = new Set(["run-fenced", "person-protected", "stale"])

export function runAfter(call: ToolCall, called: Called, deck: string, run: string | undefined): string | undefined {
  if (called.landed?.deck === deck) return call.name === executeTool ? called.run : undefined
  return called.refusal !== undefined && leavesRun.has(called.refusal) ? undefined : run
}

export function upTo(steps: readonly AiraStep[], kept: readonly ReplyBlock[]): readonly AiraStep[] {
  const ids = new Set(kept.map((block) => (block.type === "tool_use" ? block.id : "")))
  return steps.slice(0, steps.findLastIndex((step) => step.kind === "tool" && ids.has(step.id)) + 1)
}

export type EarlyCalls = ReturnType<typeof earlyCalls>

export function earlyCalls(
  run: ((call: ToolCall) => Promise<Ran>) | undefined,
  landed: (call: ToolCall, ran: Ran) => void,
  again = false,
) {
  const blocks: ReplyBlock[] = []
  const running = new Map<string, Promise<Ran | undefined>>()
  let kept = 0
  let open = run !== undefined
  let last: Promise<unknown> = Promise.resolve()
  let asks = false
  return {
    again,
    forget: () => void blocks.splice(0),
    text(text: string) {
      const before = blocks.at(-1)
      if (before?.type === "text") blocks[blocks.length - 1] = { type: "text", text: `${before.text}${text}` }
      else blocks.push({ type: "text", text })
    },
    call(call: ToolCall) {
      open &&= call.name === executeTool
      if (!open || run === undefined) return
      blocks.push(call)
      kept = blocks.length
      const ran = last.then(async () => {
        if (asks) return undefined
        const done = await run(call)
        asks = done.called.ask !== undefined
        landed(call, done)
        return done
      })
      last = ran
      running.set(call.id, ran)
    },
    ran: (id: string) => running.get(id),
    written: (): readonly ReplyBlock[] | undefined => (kept === 0 ? undefined : blocks.slice(0, kept)),
    settled: async () => (await Promise.all(running.values())).flatMap((ran) => ran ?? []),
  }
}
