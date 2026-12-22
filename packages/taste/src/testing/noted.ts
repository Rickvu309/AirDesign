import * as doom from "@airdesign/doom"
import { expect } from "vitest"
import { block, formats, problemRules, styles } from "../index.js"
import { type BlockNote, notesOf } from "../tree/index.js"

const estimate = doom.measureWith({})

export function noted(name: string, props: object, size = formats[0]!.size) {
  const { theme } = styles[0]!
  let problems: readonly unknown[] = []
  const notes: readonly BlockNote[] = notesOf(() => {
    const tree = block(name, props, { theme, size })
    const grown = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
    problems = doom.layoutProblems(grown.doom, grown.slides, estimate, problemRules)
  })
  return { notes: notes.map(({ field, code, note }) => ({ field, code, note })), problems }
}

export const drawnWith = (...notes: readonly (readonly [field: string, code: string, words: string])[]) => ({
  notes: notes.map(([field, code, words]) => ({ field, code, note: expect.stringContaining(words) })),
  problems: [],
})
