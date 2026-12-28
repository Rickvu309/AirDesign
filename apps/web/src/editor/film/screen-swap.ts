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
  readonly opens?: true
}

type Parts = SwappedScreen["added"]

const listed = (names: readonly string[]) =>
  names.length > 1 ? words.both(names.slice(0, -1).join(", "), names.at(-1)!) : names.join("")
const some = (names: readonly string[]) =>
  names.length > wholeList ? words.more(names.slice(0, wholeList).join(", "), names.length - wholeList) : listed(names)
const stands = (view: doom.Doom, node: doom.NodeId) => doom.onDeck(view.nodes, node)
const idsOf = (parts: Parts) => parts.map(({ node }) => node)

function hiddenNotes(out: Parts): SwapNote[] {
  const wordless = out.filter(({ name }) => name === "")
  const all = [...new Set(out.map(({ name }) => name))].filter((name) => name !== "")
  const notes = Array.from({ length: Math.ceil(all.length / wholeList) }, (_, at): SwapNote => {
    const names = all.slice(at * wholeList, (at + 1) * wholeList)
    const nodes = idsOf(out.filter(({ name }) => names.includes(name)))
    return { text: words.out(listed(names), names.length === 1), act: "back", nodes }
  })
  return wordless.length === 0
    ? notes
    : [...notes, { text: words.wordless(wordless.length), act: "back", nodes: idsOf(wordless) }]
}

export function swapNotes(
  { added, lost, out, check }: SwappedScreen,
  removed: readonly doom.NodeId[] = [],
): readonly SwapNote[] {
  const told = (parts: Parts, line: (names: string, one: boolean) => string): SwapNote[] => {
    const names = [...new Set(parts.map(({ name }) => name).filter((name) => name !== ""))]
    return names.length === 0 ? [] : [{ text: line(some(names), names.length === 1), act: "look", nodes: idsOf(parts) }]
  }
  const [first, ...more] = [
    ...told(added, words.added),
    ...hiddenNotes(out),
    ...told(check, words.check),
    ...(lost.length === 0
      ? []
      : [{ text: words.lost(some(lost), lost.length === 1), act: "read", nodes: removed } as const]),
  ]
  return first === undefined ? [] : [{ ...first, opens: true }, ...more]
}

export function stillTrue(view: doom.Doom, notes: readonly SwapNote[]): readonly SwapNote[] {
  const isHidden = (node: doom.NodeId) => doom.propOf(view.nodes.get(node), "hidden") === true
  return notes.filter(({ act, nodes }) =>
    nodes.every((node) => stands(view, node) === (act !== "read") && (act !== "back" || isHidden(node))),
  )
}

export function withNotes(held: readonly SwapNote[], fresh: readonly SwapNote[]): readonly SwapNote[] {
  const told = new Set(fresh.flatMap(({ nodes }) => nodes))
  const left = held.filter(({ act, nodes }) => act === "back" && !nodes.some((node) => told.has(node)))
  return [...fresh, ...left.map(({ text, act, nodes }) => ({ text, act, nodes }))]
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
  const before = client.view()
  const writes = answer.writes.filter(sameBox(asked, before))
  if (writes.length > 0 && !client.push(writes).ok) return "failed"
  const after = client.view()
  const removed = [...new Set(writes.map(({ node }) => node))].filter(
    (node) => stands(before, node) && !stands(after, node),
  )
  const notes = swapNotes(answer, removed)
  tell(notes)
  const { whole, changed, added, gone, out } = answer
  const isSame = !whole && changed + added.length + gone.length + out.length === 0
  if (notes.length === 0) toast.refusal(isSame ? words.same : words.swapped)
  return "swapped"
}
