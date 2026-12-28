import { readStoredPicture, type StoredPicture, type SwappedScreen } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { toast } from "@/components/ui/toast"
import { filmCopy } from "@/copy/film-copy"
import { sameIds } from "@/lib/doom-slice"
import type { EditorClient } from "../deck-session/index"
import { screenSwap } from "../photo-edit/index"

const words = filmCopy.screens
const waitMs = 45_000
const wholeList = 3
const mostAsks = 3

type Told = { readonly node: doom.NodeId; readonly name: string; readonly look?: unknown }
export type SwapNote = {
  readonly id: string
  readonly kind: "added" | "out" | "check" | "lost"
  readonly parts: readonly Told[]
  readonly opens?: true
}
type Parts = SwappedScreen["added"]

const lookOf = (view: doom.Doom, node: doom.NodeId) => {
  const layer = view.nodes.get(node)
  return doom.propOf(layer, "text")?.chars ?? doom.propOf(layer, "fills") ?? null
}
const stands = (view: doom.Doom, node: doom.NodeId) => doom.onDeck(view.nodes, node)
const namesOf = ({ parts }: SwapNote) => [...new Set(parts.map(({ name }) => name).filter((name) => name !== ""))]

function listed(names: readonly string[]): string {
  const [last, ...more] = [names.at(-1) ?? "", ...names.slice(0, -1)]
  if (names.length > wholeList) return words.more(names.slice(0, wholeList).join(", "), names.length - wholeList)
  return more.length === 0 ? last : words.both(more.join(", "), last)
}

export function noteText(note: SwapNote): string {
  const names = namesOf(note)
  const text =
    names.length === 0 ? words.wordless(note.parts.length) : words[note.kind](listed(names), names.length === 1)
  return note.opens ? `${words.swapped} ${text}` : text
}

function outNotes(out: readonly Told[]): (readonly Told[])[] {
  const named = [...new Set(out.map(({ name }) => name))].filter((name) => name !== "")
  const groups = Array.from({ length: Math.ceil(named.length / wholeList) }, (_, at) =>
    named.slice(at * wholeList, (at + 1) * wholeList),
  )
  return [...groups, [""]].map((names) => out.filter(({ name }) => names.includes(name)))
}

export function swapNotes(
  view: doom.Doom,
  { added, lost, out, check }: Pick<SwappedScreen, "added" | "lost" | "out" | "check">,
  removed: readonly doom.NodeId[] = [],
): readonly SwapNote[] {
  const seen = (parts: Parts): Told[] => parts.map((part) => ({ ...part, look: lookOf(view, part.node) }))
  const told = (kind: SwapNote["kind"], parts: readonly Told[]): Omit<SwapNote, "id">[] =>
    parts.length === 0 || (kind !== "out" && parts.every(({ name }) => name === "")) ? [] : [{ kind, parts }]
  const gone = lost.flatMap((name) => removed.map((node) => ({ node, name })))
  return [
    ...told("added", seen(added)),
    ...outNotes(seen(out)).flatMap((parts) => told("out", parts)),
    ...told("check", seen(check)),
    ...told("lost", gone),
  ].map((note, at) => ({
    ...note,
    id: [note.kind, ...note.parts.map(({ node }) => node)].join(" "),
    ...(at === 0 && { opens: true }),
  }))
}

const latest =
  (view: doom.Doom, kind: SwapNote["kind"]) =>
  (part: Told): Told[] => {
    if (kind === "lost") return stands(view, part.node) ? [] : [part]
    if (!stands(view, part.node)) return []
    if (kind !== "out") return [part]
    if (doom.propOf(view.nodes.get(part.node), "hidden") !== true) return []
    const look = lookOf(view, part.node)
    if (doom.sameValue(look, part.look)) return [part]
    return [{ node: part.node, name: typeof look === "string" ? look : "", look }]
  }

export function notesNow(view: doom.Doom, notes: readonly SwapNote[]): readonly SwapNote[] {
  return notes.flatMap((note) => {
    const parts = note.parts.flatMap(latest(view, note.kind))
    if (parts.length === 0 || (note.kind === "lost" && parts.length < note.parts.length)) return []
    if (parts.length === note.parts.length && parts.every((part, at) => part === note.parts[at])) return [note]
    if (note.kind !== "out") return [{ ...note, parts }]
    const [first, ...more] = outNotes(parts).filter((group) => group.length > 0)
    return [
      { ...note, parts: first! },
      ...more.map((group) => ({ id: `${note.id} ${group[0]!.node}`, kind: note.kind, parts: group })),
    ]
  })
}

export function withoutParts(notes: readonly SwapNote[], done: readonly Told[]): readonly SwapNote[] {
  const nodes = new Set(done.map(({ node }) => node))
  return notes.flatMap((note) => {
    const parts = note.parts.filter(({ node }) => !nodes.has(node))
    return parts.length === 0 ? [] : [parts.length === note.parts.length ? note : { ...note, parts }]
  })
}

export function withNotes(held: readonly SwapNote[], fresh: readonly SwapNote[]): readonly SwapNote[] {
  const told = fresh.flatMap(({ parts }) => parts)
  const left = withoutParts(held, told).filter(({ kind }) => kind === "out")
  return [...fresh, ...left.map(({ id, kind, parts }) => ({ id, kind, parts }))]
}

const sameBox = (asked: doom.Doom, now: doom.Doom) => {
  const boxOf = (view: doom.Doom, node: doom.NodeId) => doom.propOf(view.nodes.get(node), "box") ?? null
  return ({ node, prop }: doom.Write) => prop !== "box" || doom.sameValue(boxOf(asked, node), boxOf(now, node))
}

type Editor = Pick<EditorClient, "deck" | "push" | "saved" | "view">

const touchedIn = (view: doom.Doom, slide: doom.NodeId | undefined) =>
  slide === undefined
    ? []
    : doom.descendantsOf(view, slide).flatMap((layer) => {
        const [text, opacity] = [doom.propOf(layer, "text")?.chars ?? "", doom.propOf(layer, "opacity") ?? 1]
        return doom.propOf(layer, "hidden") === true ? [layer.id] : [layer.id, text, opacity]
      })

async function askedOver(client: Editor, picture: StoredPicture, node: doom.NodeId, signal: AbortSignal) {
  const waits = AbortSignal.any([signal, AbortSignal.timeout(waitMs)])
  for (let turn = 0; turn < mostAsks; turn += 1) {
    await Promise.race([client.saved(), new Promise((resolve) => signal.addEventListener("abort", resolve))])
    const asked = client.view()
    const answer = await screenSwap(client.deck, picture, node, waits)
    const slide = doom.slideOf(asked, node)
    if (sameIds(touchedIn(asked, slide), touchedIn(client.view(), slide))) return [asked, answer] as const
  }
  return [client.view(), undefined] as const
}

export type SwapEnd = "swapped" | "elsewhere" | "failed"

export async function swapInto(
  client: Editor,
  node: doom.NodeId,
  asset: string,
  signal: AbortSignal,
  tell: (notes: readonly SwapNote[]) => void,
): Promise<SwapEnd> {
  const picture = readStoredPicture(asset)
  if (picture === undefined) return "elsewhere"
  const [asked, answer] = await askedOver(client, picture, node, signal)
  if (signal.aborted) return "failed"
  if (answer === undefined) {
    toast.refusal(words.failed)
    return "failed"
  }
  if (!answer.ok) {
    const elsewhere = answer.refusal === "other" || answer.refusal === "unsplit"
    const { refusal } = answer
    const isTold = refusal === "other" || refusal === "blurry" || refusal === "covered"
    toast.refusal(isTold ? words[refusal] : elsewhere ? words.unsplit : words.failed)
    return elsewhere ? "elsewhere" : "failed"
  }
  const before = client.view()
  const writes = answer.writes.filter(sameBox(asked, before))
  if (writes.length > 0 && !client.push(writes).ok) return "failed"
  const after = client.view()
  const removed = [...new Set(writes.map(({ node }) => node))].filter(
    (node) => stands(before, node) && !stands(after, node),
  )
  const notes = swapNotes(after, answer, removed)
  tell(notes)
  const { whole, changed, added, gone, out } = answer
  const isSame = !whole && changed + added.length + gone.length + out.length === 0
  if (answer.message !== undefined) toast.refusal(`${words.swapped} ${words.message[answer.message]}`)
  else if (notes.length === 0) toast.refusal(isSame ? words.same : words.swapped)
  return "swapped"
}
