import { readStoredPicture, type SwappedScreen } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { toast } from "@/components/ui/toast"
import { filmCopy } from "@/copy/film-copy"
import type { EditorClient } from "../deck-session/index"
import { screenSwap } from "../photo-edit/index"
import { tellSwap } from "./screen-swap-told"

const words = filmCopy.screens
const waitMs = 45_000
const wholeList = 3
const mostLines = 3

const some = (names: readonly string[]) =>
  names.length <= wholeList
    ? names.join(", ")
    : words.more(names.slice(0, wholeList).join(", "), names.length - wholeList)

export function swapTold({ whole, changed, added, gone, kept, lost, out, check }: SwappedScreen): readonly string[] {
  const parts = changed + added.length + gone.length
  const tell = (names: readonly string[], line: (names: string) => string) =>
    names.length === 0 ? [] : [line(some(names))]
  return [
    whole ? words.replaced : parts === 0 ? words.same : words.swapped(parts),
    ...tell(out, words.out),
    ...tell(
      check.map(({ name }) => name),
      words.check,
    ),
    ...tell(added, words.added),
    ...tell(lost, words.lost),
    ...tell(kept, words.kept),
  ].slice(0, mostLines)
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
  look: (node: doom.NodeId) => void,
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
  const [first, ...more] = swapTold(answer)
  if (more.length === 0) toast.refusal(first!)
  else tellSwap([first!, ...more], answer.check[0]?.node, look)
  return "swapped"
}
