import { deckFormat } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { useEffect, useEffectEvent, type Dispatch, type SetStateAction } from "react"
import type { Reviewed, SlideNote } from "./note-message"

type Packed = Omit<Reviewed, "notes"> & {
  readonly notes: readonly (Omit<SlideNote, "sent"> & { readonly sent: number | null })[]
  readonly decks: readonly unknown[]
}

type Heard = "ask" | Packed

function packed(reviewed: Reviewed): Packed {
  const decks = [...new Set(reviewed.notes.flatMap(({ sent }) => sent ?? []))]
  return {
    ...reviewed,
    notes: reviewed.notes.map((note) => ({ ...note, sent: note.sent === null ? null : decks.indexOf(note.sent) })),
    decks: decks.map(doom.foldToJson),
  }
}

function unpacked({ decks, ...held }: Packed): Reviewed {
  const read = decks.map(doom.readFold)
  return {
    ...held,
    notes: held.notes.flatMap((note): readonly SlideNote[] => {
      if (note.sent === null) return [{ ...note, sent: null }]
      const sent = read[note.sent]
      return sent === undefined || doom.isRefusal(sent) ? [] : [{ ...note, sent }]
    }),
    last: held.last === "sent" ? "sent" : "none",
    open: null,
  }
}

export function NotesLine({
  deck,
  reviewed,
  setReviewed,
}: {
  readonly deck: string
  readonly reviewed: Reviewed
  readonly setReviewed: Dispatch<SetStateAction<Reviewed>>
}) {
  const answer = useEffectEvent((line: BroadcastChannel) => {
    if (reviewed.turn > 0) line.postMessage(packed(reviewed) satisfies Heard)
  })
  useEffect(() => {
    let line: BroadcastChannel
    try {
      line = new BroadcastChannel(`airdesign-notes-1:${String(deckFormat)}:${deck}`)
    } catch {
      return
    }
    const taken = new Set<Reviewed>()
    line.onmessage = ({ data }: MessageEvent<Heard>) => {
      if (data === "ask") return answer(line)
      const next = unpacked(data)
      taken.add(next)
      setReviewed((was) => ((was.turn === 0 || taken.has(was)) && next.turn > was.turn ? next : was))
    }
    line.postMessage("ask" satisfies Heard)
    return () => line.close()
  }, [deck, setReviewed])
  return null
}
