import { startsEmpty } from "@/aira/aira-context"
import type { AiraChat } from "@/aira/aira-chat"

const calls = /(?<![.\w])[a-z]\w*(?=\()/gu
const touches: ReadonlySet<string> = new Set(["get", "update", "animate", "screenshot", "if", "for", "while"])
const shot = /\binsert\(\s*\{[^}]*\bkind:\s*["'`]shot["'`]/u
const words = /\btext\s*:/u
const slips: ReadonlySet<string> = new Set(["field", "dead", "kind", "base", "batch"])

const onlyTouches = (script: string) =>
  !words.test(script) && (script.match(calls) ?? []).every((name) => touches.has(name))

export function pastTries(chat: AiraChat): readonly string[] {
  const turn = chat.history.slice(chat.requestAt ?? 0)
  const steps = chat.exchanges.at(-1)?.steps ?? []
  if (!startsEmpty(turn[0]) || steps.some((step) => step.kind === "added")) return []
  const scripts = new Map<string, string>()
  for (const { role, content } of turn) {
    if (role !== "assistant" || typeof content === "string") continue
    for (const block of content)
      if (block.type === "tool_use" && typeof block.input.script === "string") scripts.set(block.id, block.input.script)
  }
  const tried = steps.flatMap((step) => (step.kind === "tool" && scripts.has(step.id) ? [step] : []))
  const scriptOf = ({ id }: { readonly id: string }) => scripts.get(id) ?? ""
  if (!tried.some((step) => step.state === "done" && shot.test(scriptOf(step)))) return []
  return tried
    .filter((step) => step.state === "refused" && slips.has(step.refusal ?? "") && onlyTouches(scriptOf(step)))
    .map(({ id }) => id)
}
