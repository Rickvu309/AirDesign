import * as doom from "@airdesign/doom"
import { bringFilmFiles, type Clip, keepMedia, ownMedia, readMedia, shelveClip, shelvedClip } from "@airdesign/live"
import { storedModelsIn } from "@airdesign/taste"
import type { GestureId } from "@/lib/gestures"
import { flipIntents, ungrouped, wrapped } from "./arrange-intents"
import { intentWrites, removeIntents } from "../deck-session/index"
import { toggleIntents } from "../deck-session/index"
import { noSelection, type Selection } from "../deck-session/index"
import type { SlideGeometry } from "@/editing/slide-geometry"
import type { EditorClient } from "../deck-session/index"
import { flushPictures, pictureRefused } from "../deck-session/index"

type ArrangeContext = {
  readonly client: EditorClient
  readonly view: doom.Doom
  readonly geometry: SlideGeometry
  readonly measure: doom.Measure | null
  readonly selection: Selection
  readonly slide: doom.NodeId
  readonly onSelection: (next: Selection) => void
}

type Held = Clip & { readonly mark: string; marked: boolean }

let held: Held | null = null
let marking = false

const markOf = (copy: Held) => `<meta name="airdesign-layers" content="${copy.mark}">`
const markIn = (html: string) => /<meta name="airdesign-layers" content="([0-9a-f-]{36})">/.exec(html)?.[1]

export function markCopy(data: DataTransfer): boolean {
  if (!marking || held === null) return false
  marking = false
  data.setData("text/html", markOf(held))
  held.marked = true
  return true
}

function pictures(copy: Clip): readonly string[] {
  const found = new Set<string>()
  for (const root of copy.roots) {
    const node = copy.view.nodes.get(root)
    const held = node === undefined ? [] : [node, ...doom.descendantsOf(copy.view, root)]
    for (const sha256 of storedModelsIn(held)) found.add(sha256)
    for (const each of held) {
      const painted = each as { readonly fills?: readonly doom.Paint[]; readonly strokes?: readonly doom.Paint[] }
      for (const paint of [...(painted.fills ?? []), ...(painted.strokes ?? [])])
        if (paint.kind === "image" && doom.embeddedPng(paint.asset) === null) found.add(paint.asset)
    }
  }
  return [...found]
}

async function carried(from: string, into: string, assets: readonly string[]): Promise<void> {
  const found = await readMedia(from, assets)
  const own = await ownMedia(from)
  for (const [sha256, bytes] of found) await keepMedia(into, bytes, own.has(sha256))
  void flushPictures(into)
}

async function carriedFilm(from: string, into: string, media: readonly string[]): Promise<readonly string[]> {
  const { files, refused } = await bringFilmFiles(into, from, media)
  if (refused) pictureRefused(into)
  return refused ? [] : media.filter((sha256) => !files.has(sha256))
}

function copiesFor({ client, view, selection, slide }: ArrangeContext, copy: Clip): doom.Copies {
  const from = { ...copy, sameFile: copy.deck === client.deck }
  return doom.pasteWrites(from, view, pasteTarget(view, selection, slide), client.mint)
}

function pasteNow(context: ArrangeContext, copy: Clip): void {
  const copies = copiesFor(context, copy)
  landed(context, copies.writes, copies.roots)
}

function pasteHeld(context: ArrangeContext, copy: Clip): void {
  const into = context.client.deck
  const assets = copy.deck === into ? [] : pictures(copy)
  const media = copy.deck === into ? [] : doom.filmMediaIn(copiesFor(context, copy).writes)
  if (assets.length + media.length === 0) return pasteNow(context, copy)
  void carriedFilm(copy.deck, into, media)
    .then((left) => carried(copy.deck, into, [...assets, ...left]))
    .catch(() => undefined)
    .then(() => pasteNow({ ...context, view: context.client.view() }, copy))
}

export function hasHeldClip(): boolean {
  return held !== null
}

export function pasteHeldClip(context: ArrangeContext): boolean {
  if (held === null) return false
  pasteHeld(context, held)
  return true
}

export function pastedLayers(context: ArrangeContext, data: DataTransfer | null): boolean {
  const mark = markIn(data?.getData("text/html") ?? "")
  if (mark === undefined) return false
  if (held?.mark === mark) pasteHeld(context, held)
  else
    void shelvedClip(mark)
      .then((clip) => {
        if (clip !== undefined) pasteHeld({ ...context, view: context.client.view() }, clip)
      })
      .catch(() => undefined)
  return true
}

function pasteTarget(view: doom.Doom, selection: Selection, slide: doom.NodeId): doom.NodeId {
  const [first] = selection.ids
  if (first === undefined) return slide
  if (selection.ids.length === 1 && view.nodes.get(first)?.type === "frame") return first
  return doom.parentOf(view.nodes.get(first))?.id ?? slide
}

function landed(context: ArrangeContext, writes: readonly doom.Write[], selected?: readonly doom.NodeId[]) {
  if (!context.client.push(writes).ok) return
  if (selected !== undefined) context.onSelection({ ids: selected, inside: context.selection.inside })
}

function compiled(context: ArrangeContext, intents: readonly doom.Intent[]) {
  if (intents.length === 0) return
  const made = intentWrites(context.view, intents, { measure: context.measure })
  if (made !== null) landed(context, made.writes)
}

export function arranged(gesture: GestureId | null, context: ArrangeContext): boolean {
  const { client, view, geometry, measure, selection } = context
  const ids = selection.ids
  switch (gesture) {
    case "duplicate": {
      const copies = doom.duplicateWrites(view, ids, client.mint)
      landed(context, copies.writes, copies.roots)
      return true
    }
    case "copy":
    case "cut": {
      const roots = ids.filter((id) => view.nodes.has(id))
      if (roots.length > 0) {
        const copy = { view, roots, deck: client.deck, mark: crypto.randomUUID(), marked: false }
        held = copy
        marking = true
        setTimeout(() => {
          marking = false
          void shelveClip(copy.mark, copy).catch(() => undefined)
        }, 0)
      }
      if (gesture === "cut") {
        compiled(context, removeIntents(view, roots))
        context.onSelection(noSelection)
      }
      return true
    }
    case "paste": {
      if (held === null || held.marked) return false
      pasteHeld(context, held)
      return true
    }
    case "group":
    case "frame": {
      const made = wrapped(view, geometry, ids, gesture === "group" ? "group" : "frame", client.mint, measure)
      if (made !== null) landed(context, made.writes, made.selected)
      return true
    }
    case "ungroup": {
      const made = ungrouped(view, geometry, ids, measure)
      if (made !== null) landed(context, made.writes, made.selected)
      return true
    }
    case "forward":
    case "backward":
    case "front":
    case "back":
      landed(context, doom.reorderWrites(view, ids, gesture))
      return true
    case "flip-horizontal":
    case "flip-vertical":
      compiled(context, flipIntents(view, geometry, ids, gesture === "flip-horizontal" ? "horizontal" : "vertical"))
      return true
    case "hide":
    case "lock":
      compiled(context, toggleIntents(view, ids, gesture === "hide" ? "hidden" : "locked"))
      return true
    default:
      return false
  }
}
