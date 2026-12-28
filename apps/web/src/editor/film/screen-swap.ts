import { readStoredPicture, type SwappedScreen } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { toast } from "@/components/ui/toast"
import { filmCopy } from "@/copy/film-copy"
import type { EditorClient } from "../deck-session/index"
import { screenSwap } from "../photo-edit/index"

const words = filmCopy.screens
const waitMs = 45_000
const wholeList = 3

export type SwapNote = {
  readonly text: string
  readonly act: "look" | "back" | "read"
  readonly nodes: readonly doom.NodeId[]
}

const some = (names: readonly string[]) =>
  names.length > wholeList
    ? words.more(names.slice(0, wholeList).join(", "), names.length - wholeList)
    : names.length > 1
      ? words.both(names.slice(0, -1).join(", "), names.at(-1)!)
      : names.join("")

export function swapNotes({ added, lost, out, check }: SwappedScreen): readonly SwapNote[] {
  const told = (
    act: SwapNote["act"],
    parts: SwappedScreen["added"],
    line: (names: string, one: boolean) => string,
  ): SwapNote[] => {
    const named = parts.filter(({ name }) => name !== "")
    if (named.length === 0) return []
    const names = [...new Set(named.map(({ name }) => name))]
    return [{ text: line(some(names), names.length === 1), act, nodes: parts.map(({ node }) => node) }]
  }
  const [first, ...more] = [
    ...told("look", added, words.added),
    ...told("back", out, words.out),
    ...told("look", check, words.check),
    ...(lost.length === 0
      ? []
      : [{ text: words.lost(some(lost), lost.length === 1), act: "read", nodes: [] } as const]),
  ]
  return first === undefined ? [] : [{ ...first, text: `${words.swapped} ${first.text}` }, ...more]
}

const sameBox = (asked: doom.Doom, now: doom.Doom) => {
  const boxOf = (view: doom.Doom, node: doom.NodeId) => doom.propOf(view.nodes.get(node), "box") ?? null
  return ({ node, prop }: doom.Write) => prop !== "box" || doom.sameValue(boxOf(asked, node), boxOf(now, node))
}

export type SwapEnd = "swapped" | "elsewhere" | "failed"

export async function swapInto(
  client: Pick<EditorClient, "deck" | "push" | "saved" | "view">,
  node: doom.NodeId,
  asset: string,
  signal: AbortSignal,
  tell: (notes: readonly SwapNote[]) => void,
): Promise<SwapEnd> {
  const picture = readStoredPicture(asset)
  if (picture === undefined) return "elsewhere"
  await Promise.race([client.saved(), new Promise((resolve) => signal.addEventListener("abort", resolve))])
  const asked = client.view()
  const answer = await screenSwap(client.deck, picture, node, AbortSignal.any([signal, AbortSignal.timeout(waitMs)]))
  if (signal.aborted) return "failed"
  if (!answer.ok) {
    const elsewhere = answer.refusal === "other" || answer.refusal === "unsplit"
    toast.refusal(answer.refusal === "other" ? words.other : elsewhere ? words.unsplit : words.failed)
    return elsewhere ? "elsewhere" : "failed"
  }
  const writes = answer.writes.filter(sameBox(asked, client.view()))
  if (writes.length > 0 && !client.push(writes).ok) return "failed"
  const notes = swapNotes(answer)
  tell(notes)
  const { whole, changed, added, gone, out } = answer
  const isSame = !whole && changed + added.length + gone.length + out.length === 0
  if (notes.length === 0) toast.refusal(isSame ? words.same : words.swapped)
  return "swapped"
}
