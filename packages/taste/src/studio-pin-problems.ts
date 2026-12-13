import type { NodeId } from "@airdesign/doom"

import { BlockPropertyError, fixedFacts } from "./tree/index.js"
import { pinPointNotes, readStudio } from "./families/figures/index.js"

const kept = new Map<string, readonly string[]>()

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
    const key = JSON.stringify(raw)
    let notes = kept.get(key)
    if (!notes) {
      notes = pinPointNotes(readStudio(raw))
      if (kept.size >= fixedFacts.drawingsKeptPerBlock) kept.delete(kept.keys().next().value!)
      kept.set(key, notes)
    }
    return notes.map((says) => ({ node, code: "figure-label-hidden" as const, says }))
  } catch (error) {
    if (error instanceof BlockPropertyError) return []
    throw error
  }
}
