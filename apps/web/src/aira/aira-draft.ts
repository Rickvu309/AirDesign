const drafts = new Map<string, string>()

export function keptDraft(deck: string): string {
  return drafts.get(deck) ?? ""
}

export function keepDraft(deck: string, draft: string): void {
  if (draft === "") drafts.delete(deck)
  else drafts.set(deck, draft)
}
