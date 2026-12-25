import { useEffect, useState } from "react"
import { leftOut, sizesCopy } from "@/copy/sizes-copy"
import { deckThumbnail } from "@/decks/thumbnail-paint"
import type { SizeFile } from "./size-rows"
import { wordsNote, type WordsNote } from "./words-left"

type Painted = Pick<SizeFile, "deck" | "doom">

const said = (note: WordsNote) => {
  if (note.kind === "left") return leftOut(note.words, note.more)
  return note.kind === "same" ? sizesCopy.sameWords : sizesCopy.newWords
}

export function SizeNote({ first, file }: { readonly first: Painted; readonly file: Painted }) {
  const [note, setNote] = useState<WordsNote>()
  const { deck: from, doom: fromAt } = first
  const { deck, doom } = file
  useEffect(() => {
    let live = true
    void Promise.all([deckThumbnail(from, fromAt.rev), deckThumbnail(deck, doom.rev)]).then(([one, other]) => {
      if (live && one?.words !== undefined && other?.words !== undefined) setNote(wordsNote(one.words, other.words))
    })
    return () => {
      live = false
    }
  }, [from, fromAt.rev, deck, doom.rev])
  return note === undefined ? "\u00a0" : <span title={said(note)}>{said(note)}</span>
}
