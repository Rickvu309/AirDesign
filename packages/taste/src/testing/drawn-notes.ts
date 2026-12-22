import type { BlockNoteCode } from "../tree/index.js"
import { notesOf } from "../tree/index.js"
import { drawn } from "./drawn-chart.js"

export function drawnNotes(name: string, props: object, w?: number) {
  let chart: ReturnType<typeof drawn> | undefined
  const notes = notesOf(() => (chart = drawn(name, props, "consulting", w)))
  return { chart: chart!, problems: chart!.problems(), notes }
}

export const noted = (field: string, code: BlockNoteCode, words: string) => ({ field, code, words })

export const saysOf = (notes: ReturnType<typeof drawnNotes>["notes"], expected: readonly ReturnType<typeof noted>[]) =>
  notes.map(({ field, code, note }, at) => {
    const words = expected[at]?.words
    return { field, code, words: words !== undefined && note.includes(words) ? words : note }
  })
