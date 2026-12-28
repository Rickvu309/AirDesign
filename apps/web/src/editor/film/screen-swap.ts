import { readStoredPicture, type SwappedScreen } from "@airdesign/catalog"
import type * as doom from "@airdesign/doom"
import { toast } from "@/components/ui/toast"
import { filmCopy } from "@/copy/film-copy"
import type { EditorClient } from "../deck-session/index"
import { screenSwap } from "../photo-edit/index"

const words = filmCopy.screens
const waitMs = 45_000
const wholeList = 3

const some = (names: readonly string[]) =>
  names.length <= wholeList
    ? names.join(", ")
    : words.more(names.slice(0, wholeList).join(", "), names.length - wholeList)

export function swapTold({ whole, changed, added, gone, lost }: SwappedScreen): string {
  const parts = changed + added.length + gone.length
  const what = whole ? words.replaced : parts === 0 ? words.same : words.swapped(parts)
  return lost.length === 0 ? what : `${what} ${words.lost(some(lost))}`
}

export type SwapEnd = "swapped" | "elsewhere" | "failed"

export async function swapInto(
  client: Pick<EditorClient, "deck" | "push" | "saved">,
  node: doom.NodeId,
  asset: string,
  signal: AbortSignal,
): Promise<SwapEnd> {
  const picture = readStoredPicture(asset)
  if (picture === undefined) return "elsewhere"
  await Promise.race([client.saved(), new Promise((resolve) => signal.addEventListener("abort", resolve))])
  const answer = await screenSwap(client.deck, picture, node, AbortSignal.any([signal, AbortSignal.timeout(waitMs)]))
  if (signal.aborted) return "failed"
  if (!answer.ok) {
    const elsewhere = answer.refusal === "other" || answer.refusal === "unsplit"
    toast.refusal(answer.refusal === "other" ? words.other : elsewhere ? words.unsplit : words.failed)
    return elsewhere ? "elsewhere" : "failed"
  }
  if (answer.writes.length > 0 && !client.push(answer.writes).ok) return "failed"
  toast.refusal(swapTold(answer))
  return "swapped"
}
