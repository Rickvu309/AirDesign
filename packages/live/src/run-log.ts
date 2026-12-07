import * as doom from "@airdesign/doom"
import type { DeckId } from "@airdesign/catalog"
import type { DoomRemote } from "./doom-remote.js"
import { writtenNodes } from "./open-ask.js"

export async function runInLog(
  remote: DoomRemote,
  deck: DeckId,
  viewOf: () => doom.Doom,
  run: string,
  hold: (nodes: readonly string[]) => Promise<boolean>,
): Promise<doom.RunEdit[] | "size" | "expired" | undefined> {
  const answer = await remote.run?.({ deck, run })
  if (answer === undefined) return undefined
  if (!answer.ok) {
    if (answer.refusal === "size" || answer.refusal === "expired") return answer.refusal
    throw new Error(answer.refusal)
  }
  if (answer.edits.length === 0) return undefined
  const named = [
    ...writtenNodes([...answer.edits.map((raw) => (raw as { readonly writes?: unknown }).writes), answer.replaced]),
  ]
  const missing = named.filter((node) => !viewOf().nodes.has(node as doom.NodeId))
  if (missing.length > 0 && !(await hold(missing))) return undefined
  const view = viewOf()
  const known = new Map(view.nodes)
  const edits: doom.RunEdit[] = []
  for (const [index, raw] of answer.edits.entries()) {
    const read = doom.readRunEdit(raw, answer.replaced[index], { ...view, nodes: known })
    if (doom.isRefusal(read)) return undefined
    for (const write of read.writes)
      if (write.prop === "type" && !known.has(write.node))
        known.set(write.node, { id: write.node, rev: read.rev, type: write.value } as doom.Node)
    edits.push(read)
  }
  return edits
}
