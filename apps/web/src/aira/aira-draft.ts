import { useEffect, useState } from "react"

const drafts = new Map<string, string>()

function keptDraft(deck: string): string {
  return drafts.get(deck) ?? ""
}

function keepDraft(deck: string, draft: string): void {
  if (draft === "") drafts.delete(deck)
  else drafts.set(deck, draft)
}

export function useKeptDraft(deck: string, first: string | undefined) {
  const [draft, setDraft] = useState(() => first ?? keptDraft(deck))
  useEffect(() => {
    keepDraft(deck, draft)
  }, [deck, draft])
  return [draft, setDraft] as const
}
