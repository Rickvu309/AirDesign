import { fixedFacts } from "./fixed-facts.js"

export const blockNoteCodes = ["block-count", "block-words", "block-form"] as const
export type BlockNoteCode = (typeof blockNoteCodes)[number]
export type BlockNote = { readonly field: string; readonly code: BlockNoteCode; readonly note: string }

const keptMost = fixedFacts.blockNotesKept

let noting: BlockNote[] | undefined
const kept = new Map<string, readonly BlockNote[]>()

const added = (into: BlockNote[], { field, code, note }: BlockNote) => {
  if (!into.some((each) => each.field === field && each.note === note)) into.push({ field, code, note })
}

export function advise(field: string, code: BlockNoteCode, note: string): void {
  if (noting !== undefined) added(noting, { field, code, note })
}

export function pastMost(
  field: string,
  given: number,
  most: number,
  { things, reads, fix }: { readonly things: string; readonly reads: string; readonly fix: string },
): void {
  if (given > most)
    advise(
      field,
      "block-count",
      `${String(given)} ${things} are more than the ${String(most)} ${reads} reads well with. ${fix}`,
    )
}

export const noteKey = (block: string, props: unknown): string => `${block}\n${JSON.stringify(props)}`

export function noted<T>(key: string, build: () => T): T {
  const outer = noting
  const own: BlockNote[] = []
  noting = own
  try {
    const made = build()
    kept.delete(key)
    kept.set(key, own)
    if (kept.size > keptMost) kept.delete(kept.keys().next().value!)
    return made
  } finally {
    noting = outer
    if (outer !== undefined) for (const each of own) added(outer, each)
  }
}

export const notesKept = (key: string): readonly BlockNote[] | undefined => kept.get(key)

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
