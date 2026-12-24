import type * as doom from "@airdesign/doom"
import { slideNotesCopy } from "@/copy/slide-notes-copy"
import type { Bounds } from "@/editing/slide-geometry"
import { slideNumber } from "@/lib/slide-numbering"

export type SlideNote = {
  readonly id: number
  readonly slide: doom.NodeId
  readonly layers: readonly doom.NodeId[]
  readonly name: string
  readonly words: string
  readonly at: Bounds
  readonly sent: doom.Doom | null
  readonly seen: boolean
}

export const wordsLimit = 500

const messageLimit = 8000

const nameLimit = 200

const layersNamed = 12

const plain = (words: string) =>
  words
    .replaceAll(/(?!\u200d|\s)[\p{Cc}\p{Cf}]/gu, "")
    .replaceAll(/\s+/g, " ")
    .trim()

const layersOf = (layers: readonly doom.NodeId[]) =>
  [
    ...layers.slice(0, layersNamed),
    ...(layers.length > layersNamed ? [slideNotesCopy.more(layers.length - layersNamed)] : []),
  ].join(", ")

export type Reviewed = {
  readonly notes: readonly SlideNote[]
  readonly made: number
  readonly last: "none" | "sending" | "refused" | "sent"
  readonly open: { readonly id: number; readonly from: "pin" | "layers" } | null
  readonly follows: doom.NodeId | null
  readonly turn: number
}

export const turned = (was: Reviewed, to: Partial<Reviewed>): Reviewed => ({ ...was, ...to, turn: was.turn + 1 })

export const unsent = (note: SlideNote) => note.sent === null && plain(note.words) !== ""

export function waitingNotes(slides: readonly doom.NodeId[], notes: readonly SlideNote[]): readonly SlideNote[] {
  return slides.flatMap((slide) => notes.filter((note) => note.slide === slide && unsent(note)))
}

export function noteMessage(
  deck: { readonly id: string; readonly name: string; readonly product: doom.Product },
  slides: readonly doom.NodeId[],
  waiting: readonly SlideNote[],
): { readonly text: string; readonly told: readonly SlideNote[] } {
  const say = slideNotesCopy.told[deck.product]
  let text = say.message(plain(deck.name).slice(0, nameLimit), deck.id)
  const told: SlideNote[] = []
  for (const [index, note] of waiting.entries()) {
    const line = say.line(
      index + 1,
      slideNumber(slides.indexOf(note.slide)),
      note.slide,
      plain(note.name),
      layersOf(note.layers),
      plain(note.words),
    )
    if (text.length + 1 + line.length > messageLimit) break
    text += `\n${line}`
    told.push(note)
  }
  return { text, told }
}
