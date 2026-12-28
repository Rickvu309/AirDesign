import * as doom from "@airdesign/doom"
import { filmCopy } from "@/copy/film-copy"
import { sameIds } from "@/lib/doom-slice"

const usualTempo = 120
const letters = 26
const long = { film: 9, shot: 4 } as const
const kept = 0.75

type Seen = { readonly node: doom.Node; readonly there: boolean }

const movesOf = (node: doom.Node) => doom.propOf(node, "motion")?.moves ?? []

const unseen = (pose: doom.Move["from"]) =>
  pose !== undefined && (pose.mask === true || [pose.opacity, pose.typed, pose.reveal].includes(0))

const isUnseenAtFirst = (node: doom.Node) =>
  doom.propOf(node, "hidden") === true ||
  doom.propOf(node, "opacity") === 0 ||
  movesOf(node).some(
    ({ at = 0, with: beside, after, before, from, to, steps }) =>
      unseen(from ?? steps?.[0]) || (unseen(to) && at === 0 && (beside ?? after ?? before) === undefined),
  )

function layersIn(view: doom.Doom, parent: doom.NodeId, there = true): readonly Seen[] {
  return doom.childrenOf(view, parent).flatMap((node) => {
    const own = there && !isUnseenAtFirst(node)
    return [{ node, there: own }, ...layersIn(view, node.id, own)]
  })
}

const wordsOf = (node: doom.Node | undefined) =>
  (node === undefined ? undefined : doom.propOf(node, "text")?.chars)?.replace(/\s+/gu, " ").trim() ?? ""

const sizeOf = (node: doom.Node) => Math.max(0, ...(doom.propOf(node, "text")?.spans ?? []).map(({ size = 0 }) => size))

function short(words: string): string | undefined {
  if (words.length < 2 || !/\p{L}/u.test(words)) return undefined
  const signs = [...words]
  if (signs.length <= letters) return words
  const cut = signs.slice(0, letters).join("")
  return `${cut.includes(" ") ? cut.slice(0, cut.lastIndexOf(" ")) : cut}…`
}

const opensWith = (layers: readonly Seen[]) => {
  const [largest] = layers
    .filter(({ node, there }) => there && short(wordsOf(node)) !== undefined)
    .toSorted((one, other) => sizeOf(other.node) - sizeOf(one.node))
  return short(wordsOf(largest?.node))
}

function pressedIn(view: doom.Doom, layers: readonly Seen[]): string | undefined {
  for (const { node } of layers) {
    const moves = movesOf(node)
    const pressing = moves.findIndex(({ press }) => press === true)
    const on = moves.slice(0, pressing + 1).findLast(({ to }) => to?.on !== undefined)?.to?.on
    const words = on === undefined ? [] : [view.nodes.get(on), ...layersIn(view, on).map((each) => each.node)]
    const label = words.map(wordsOf).find((each) => each !== "")
    if (label !== undefined) return short(label)
  }
  return undefined
}

function beatsOf(view: doom.Doom, shot: doom.NodeId): number {
  const { beats } = doom.propOf(view.nodes.get(shot), "timing") ??
    doom.childrenOf(view, shot).flatMap((node) => doom.shotOf(node) ?? [])[0] ?? { beats: 0 }
  return beats
}

function filmStarters(view: doom.Doom, only: readonly string[] = []): readonly string[] {
  const shots = doom
    .slidesOf(view)
    .filter(({ id }) => (only.length === 0 ? doom.propOf(view.nodes.get(id), "skipped") !== true : only.includes(id)))
  const [first] = shots
  if (first === undefined) return []
  const layers = shots.map(({ id }) => layersIn(view, id))
  const beats = shots.reduce((sum, { id }) => sum + beatsOf(view, id), 0)
  const seconds = (beats * 60) / (doom.propOf(doom.deckNode(view), "film")?.bpm ?? usualTempo)
  const [words, usual, longest] =
    only.length === 0
      ? ([filmCopy.starters.film, filmCopy.starters.anyFilm, long.film] as const)
      : ([filmCopy.starters.shot, filmCopy.starters.anyShot, long.shot] as const)
  const opening = opensWith(layers[0]!)
  const pressed = pressedIn(view, layers.flat())
  return [
    opening === undefined ? usual.opening : words.opening(opening),
    pressed === undefined ? usual.moment : words.pressed(pressed),
    seconds >= longest ? words.shorter(Math.round(seconds * kept)) : usual.time,
  ]
}

type Suggestions = { readonly deck: readonly string[]; readonly selection?: readonly string[] }

export const filmSuggestions = (view: doom.Doom, chosen: readonly string[], things = 0): Suggestions => ({
  deck: filmStarters(view),
  ...(chosen.length === 0 ? {} : { selection: things === 0 ? filmStarters(view, chosen) : filmCopy.starters.thing }),
})

export const sameSuggestions = (held: Suggestions, next: Suggestions): boolean =>
  sameIds(held.deck, next.deck) && sameIds(held.selection ?? [], next.selection ?? [])
