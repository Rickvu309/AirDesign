import { useEffect, useRef, useState } from "react"
import { keepDraft, keptDraft, notePicturesComing, picturesCutShort } from "@/lib/first-request"

export function useKeptDraft(deck: string, first: string | undefined) {
  const [draft, setDraft] = useState(() => first ?? keptDraft(deck))
  useEffect(() => {
    keepDraft(deck, draft)
  }, [deck, draft])
  return [draft, setDraft] as const
}

export function useLostPictures(deck: string, tell: () => void) {
  const latest = useRef(tell)
  useEffect(() => {
    latest.current = tell
  })
  useEffect(() => {
    if (!picturesCutShort(deck)) return
    notePicturesComing(deck, false)
    latest.current()
  }, [deck])
}
