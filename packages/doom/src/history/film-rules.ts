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
  onDeck,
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
        if (shown === undefined || outside.has(shown) || !onDeck(film.nodes, shown)) continue
        const found = within.has(shown) ? cast : shows(shown)
        if (found !== undefined) return found
      }
    }
    within.delete(slide)
    outside.add(slide)
    return undefined
  }
  for (const slide of behind.values()) {
    const found = outside.has(slide) || !onDeck(film.nodes, slide) ? undefined : shows(slide)
    if (found !== undefined) return found
  }
  return undefined
}

export function shownShots(after: Doom, writes: readonly Write[]): ReadonlyMap<string, NodeId> {
  const film = propOf(deckNode(after), "film")
  const mayShow = ({ prop }: Write) => prop === "origin" || prop === "parent" || cellOf(prop).kind === "film"
  if (film === undefined || !writes.some(mayShow)) return new Map()
  return new Map(materialsOf(film).flatMap(([id, { from }]) => ("shot" in from ? [[id, from.shot] as const] : [])))
}

function valueRefusal(after: Doom, deck: Node | undefined, { node, prop, value }: Write): Refusal | undefined {
  if (propOf(deck, "product") !== "motion")
    return { ...refuse("shape", node, prop), fault: "needs", expect: { code: "film-file" } }
  const from = (value as { readonly from?: { readonly shot?: NodeId } } | null)?.from
  const shown = from?.shot === undefined ? undefined : after.nodes.get(from.shot)
  if (shown === undefined || shown.type === "slide") return undefined
  return { ...refuse("shape", node, prop), field: "from.shot", fault: "form", expect: { code: "slide" } }
}

export function filmRefusal(after: Doom, writes: readonly Write[]): Refusal | undefined {
  const deck = deckNode(after)
  const written = writes.filter(({ prop }) => cellOf(prop).kind === "film")
  for (const write of written) {
    const refused = valueRefusal(after, deck, write)
    if (refused !== undefined) return refused
  }
  const film = propOf(deck, "film")
  if (deck === undefined || film === undefined) return undefined
  if (written.length > 0 && !fitsFilm(film)) return refuse("limit", deck.id, written.at(-1)!.prop)
  const looped = shotWithinItself(after, shownShots(after, writes))
  if (looped === undefined) return undefined
  return {
    ...refuse("cycle", deck.id, filmWriteKey(`material.${looped}`)),
    field: "from.shot",
    fault: "form",
    expect: { code: "shot-within-itself" },
  }
}

export const filmMedia = (source: Doom): readonly string[] => mediaInFilm(propOf(deckNode(source), "film"))
