export const blockNoteCodes = ["block-count", "block-words", "block-form"] as const
export type BlockNoteCode = (typeof blockNoteCodes)[number]
export type BlockNote = { readonly field: string; readonly code: BlockNoteCode; readonly note: string }

let noting: BlockNote[] | undefined

export function advise(field: string, code: BlockNoteCode, note: string): void {
  if (noting !== undefined && !noting.some((each) => each.field === field && each.note === note))
    noting.push({ field, code, note })
}

export function notesOf(build: () => unknown): readonly BlockNote[] {
  const outer = noting
  const own: BlockNote[] = []
  noting = own
  try {
    build()
    return own
  } finally {
    noting = outer
  }
}
