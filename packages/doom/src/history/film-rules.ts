import type { Doom, Node, NodeId, Refusal, Write } from "../model/index.js"
import {
  castsOf,
  cellOf,
  deckNode,
  descendantsOf,
  filmWriteKey,
  fitsFilm,
  materialsOf,
  mediaInFilm,
  propOf,
  refuse,
  type Shot,
  shotBlock,
} from "../model/index.js"

function shotOf(node: Node): Shot | undefined {
  const origin = propOf(node, "origin")
  return origin?.block === shotBlock ? (origin.props as unknown as Shot) : undefined
}

function shotWithinItself(film: Doom, behind: ReadonlyMap<string, NodeId>): string | undefined {
  const outside = new Set<NodeId>()
  const within = new Set<NodeId>()
  const shows = (slide: NodeId): string | undefined => {
    within.add(slide)
    for (const node of descendantsOf(film, slide)) {
      const shot = shotOf(node)
      for (const cast of shot === undefined ? [] : castsOf(shot)) {
        const shown = behind.get(cast)
        if (shown === undefined || outside.has(shown)) continue
        const found = within.has(shown) ? cast : shows(shown)
        if (found !== undefined) return found
      }
    }
    within.delete(slide)
    outside.add(slide)
    return undefined
  }
  for (const slide of behind.values()) {
    const found = outside.has(slide) ? undefined : shows(slide)
    if (found !== undefined) return found
  }
  return undefined
}

export function filmRefusal(after: Doom, writes: readonly Write[]): Refusal | undefined {
  const deck = deckNode(after)
  const film = propOf(deck, "film")
  if (deck === undefined || film === undefined) return undefined
  const written = writes.find(({ prop }) => cellOf(prop).kind === "film")
  if (written !== undefined) {
    const { node, prop } = written
    if (propOf(deck, "product") !== "motion")
      return { ...refuse("shape", node, prop), fault: "needs", expect: { code: "film-file" } }
    if (!fitsFilm(film)) return refuse("limit", node, prop)
  } else if (!writes.some(({ prop }) => prop === "origin" || prop === "parent")) return undefined
  const behind = new Map(
    materialsOf(film).flatMap(([id, { from }]) => ("shot" in from ? [[id, from.shot] as const] : [])),
  )
  const looped = behind.size === 0 ? undefined : shotWithinItself(after, behind)
  if (looped === undefined) return undefined
  return {
    ...refuse("cycle", deck.id, filmWriteKey(`material.${looped}`)),
    field: "from.shot",
    fault: "form",
    expect: { code: "shot-within-itself" },
  }
}

export const filmMedia = (source: Doom): readonly string[] => mediaInFilm(propOf(deckNode(source), "film"))
