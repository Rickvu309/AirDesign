import type { Doom, Node, NodeId, Refusal, Write } from "../model/index.js"
import {
  castsOf,
  cellOf,
  deckNode,
  descendantsOf,
  type Film,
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

export function shotOf(node: Node | undefined): Shot | undefined {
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

export function filmRefusal(after: Doom, writes: readonly Write[]): Refusal | undefined {
  const deck = deckNode(after)
  const written = writes.filter(({ prop }) => cellOf(prop).kind === "film")
  const first = written[0]
  if (first !== undefined && propOf(deck, "product") !== "motion")
    return { ...refuse("shape", first.node, first.prop), fault: "needs", expect: { code: "film-file" } }
  const film = propOf(deck, "film")
  if (deck === undefined || film === undefined) return undefined
  if (written.length > 0 && !fitsFilm(film)) return refuse("limit", deck.id, written.at(-1)!.prop)
  const behind = shownShots(after, writes)
  const at = (id: string) => filmWriteKey(`material.${id}`)
  for (const [id, shown] of behind) {
    const node = after.nodes.get(shown)
    if (node !== undefined && node.type !== "slide")
      return { ...refuse("shape", deck.id, at(id)), field: "from.shot", fault: "form", expect: { code: "slide" } }
  }
  const looped = shotWithinItself(after, behind)
  if (looped === undefined) return undefined
  return {
    ...refuse("cycle", deck.id, at(looped)),
    field: "from.shot",
    fault: "form",
    expect: { code: "shot-within-itself" },
  }
}

export const filmMedia = (source: Doom): readonly string[] => mediaInFilm(propOf(deckNode(source), "film"))

export const filmMediaIn = (writes: readonly Write[]): readonly string[] =>
  mediaInFilm(
    Object.fromEntries(
      writes.flatMap(({ prop, value }) => {
        const cell = cellOf(prop)
        return cell.kind === "film" && value !== null ? [[cell.entry, value]] : []
      }),
    ) as Film,
  )
