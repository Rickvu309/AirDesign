import type { Kit } from "../../parts/index.js"
import type { ZonePart } from "../zones/index.js"
import { sharedVendor, wordsOf } from "./stage-card.js"
import type { Cell } from "./stage-wires.js"

type Words = ReturnType<typeof wordsOf>

export function partWords(
  {
    cells,
    parts,
    stages,
    keyFor,
    field,
    joins,
  }: {
    readonly cells: readonly Cell[]
    readonly parts: readonly ZonePart[]
    readonly stages: readonly string[]
    readonly keyFor: (name: string) => string
    readonly field: { readonly name: string; readonly stages: readonly string[] } | undefined
    readonly joins: boolean
  },
  kit: Kit,
): ReadonlyMap<string, Words> {
  const vendor = sharedVendor(parts)
  const untold = kit.number("{sizing.stageService.untold}") > 0
  const shared = (cell: Cell, words: Words) =>
    field !== undefined &&
    field.stages.includes(stages[cell.stage]!) &&
    words.technology.toLowerCase() === field.name.toLowerCase()
      ? { ...words, technology: "" }
      : words
  const joined = (words: Words) =>
    joins && words.technology !== ""
      ? { ...words, role: [words.role, words.technology].filter(Boolean).join(", "), technology: "" }
      : words
  return new Map(
    cells.map((cell) => [
      cell.part.name.trim(),
      joined(shared(cell, wordsOf(cell.part, keyFor(stages[cell.stage]!), vendor, untold))),
    ]),
  )
}
