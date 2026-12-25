import type { NodeId } from "@airdesign/doom"

import { BlockPropertyError, counts } from "./tree/index.js"
import { keptStudios, pinPointNotes, readStudio, studioKey } from "./families/figures/index.js"

const facts = counts({ keptBytes: 4_194_304 })
const kept = keptStudios<readonly string[]>(facts.keptBytes)

const pointed = (pins: unknown) =>
  Array.isArray(pins) && pins.some((pin: unknown) => typeof pin === "object" && pin !== null && "at" in pin)

export function pinPointProblems(
  node: NodeId,
  given: Readonly<Record<string, unknown>>,
  defaults: Readonly<Record<string, { readonly default: unknown }>>,
) {
  if (!pointed(given.pins)) return []
  try {
    const raw = {
      ...Object.fromEntries(Object.entries(defaults).map(([key, { default: value }]) => [key, value])),
      ...given,
    }
    const key = studioKey(raw)
    let notes = kept.get(key)
    if (!notes) {
      const shown = readStudio(raw)
      notes = pinPointNotes(shown)
      if (shown.missing.length === 0) kept.keep(key, notes)
    }
    return notes.map((says) => ({ node, code: "figure-label-hidden" as const, says }))
  } catch (error) {
    if (error instanceof BlockPropertyError) return []
    throw error
  }
}
