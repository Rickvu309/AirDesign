import * as doom from "@airdesign/doom"
import { type FilmCut, isPhotoCut, type LayersCut } from "@/film-read/read-film"

type Side = "from" | "to"
type Part = NonNullable<doom.Move["part"]>
export type Said = {
  readonly node: doom.NodeId
  readonly move?: { readonly id: number; readonly side: Side }
}
export type Typed = {
  readonly said: Said
  readonly was: string
  readonly last: string
  readonly others: readonly Said[]
  readonly parts: ReadonlyMap<string, Part>
}
type Beside = readonly [LayersCut, LayersCut]

const motionOf = (view: doom.Doom, id: string) => doom.propOf(view.nodes.get(id as doom.NodeId), "motion")
const wordsOf = (view: doom.Doom, id: string) => doom.propOf(view.nodes.get(id as doom.NodeId), "text")
const keyOf = ({ node, move }: Said) => [node, move?.id, move?.side].join(" ")
const partKey = (node: string, move: number) => `${node} ${String(move)}`

const upFrom = (view: doom.Doom, id: doom.NodeId): readonly string[] => {
  const holder = doom.propOf(view.nodes.get(id), "parent")?.id
  return holder === undefined || holder === null ? [id] : [id, ...upFrom(view, holder)]
}

export function charsOf(view: doom.Doom, { node, move }: Said): string | undefined {
  if (move === undefined) return wordsOf(view, node)?.chars
  return motionOf(view, node)?.moves.find(({ id }) => id === move.id)?.[move.side]?.text
}

function saidAt(view: doom.Doom, { spans }: LayersCut, node: doom.NodeId, beat: number): Said {
  const turns = (motionOf(view, node)?.moves ?? [])
    .flatMap(({ id, from, to, back }) => {
      const span = spans.get(node)?.get(id)
      const speaks = from?.text !== undefined || to?.text !== undefined
      return span === undefined || !speaks || back === true ? [] : [{ id, from, to, ...span }]
    })
    .toSorted((one, other) => one.start - other.start)
  let said: Said = { node }
  for (const { id, from, to, start, end } of turns) {
    if (beat < (start + end) / 2) return from?.text === undefined ? said : { node, move: { id, side: "from" } }
    said = to?.text === undefined ? { node } : { node, move: { id, side: "to" } }
  }
  return said
}

export const wordsNow = (view: doom.Doom, cut: LayersCut, node: doom.NodeId, beat: number): string | undefined =>
  charsOf(view, saidAt(view, cut, node, beat))

function besideIn(cuts: readonly FilmCut[]): readonly Beside[] {
  return cuts.slice(1).flatMap((cut, at): Beside[] => {
    const before = cuts[at]!
    return isPhotoCut(cut) || isPhotoCut(before) ? [] : [[before, cut]]
  })
}

function carriedTo(view: doom.Doom, beside: readonly Beside[], said: Said): readonly Said[] {
  const slide = doom.slideOf(view, said.node)
  const above = upFrom(view, said.node)
  const chars = charsOf(view, said)
  return beside.flatMap(([before, after]) => {
    const onward = before.slide === slide
    if (!onward && after.slide !== slide) return []
    const [here, there, edge] = onward ? [before, after, Infinity] : [after, before, -Infinity]
    if (keyOf(saidAt(view, here, said.node, edge)) !== keyOf(said)) return []
    return (after.shot.same?.pairs ?? []).flatMap(({ from, to }) => {
      const [mine, theirs] = (onward ? [from, to] : [to, from]) as [string, doom.NodeId]
      if (!above.includes(mine)) return []
      const near = mine === said.node && wordsOf(view, theirs) !== undefined
      const all = near ? [theirs] : doom.descendantsOf(view, theirs).map(({ id }) => id)
      const alike = all.map((node) => saidAt(view, there, node, -edge)).filter((each) => charsOf(view, each) === chars)
      return alike.length === 1 ? alike : []
    })
  })
}

export function typedFrom(view: doom.Doom, cuts: readonly FilmCut[], said: Said): Typed {
  const beside = besideIn(cuts)
  const was = charsOf(view, said) ?? ""
  const found = new Map([[keyOf(said), said]])
  if (was !== "")
    for (const each of found.values())
      for (const next of carriedTo(view, beside, each)) if (!found.has(keyOf(next))) found.set(keyOf(next), next)
  const all = [...found.values()]
  const parts = all.flatMap(({ node, move: turn }) =>
    turn !== undefined
      ? []
      : (motionOf(view, node)?.moves ?? []).flatMap(({ id, part }) =>
          part === undefined ? [] : [[partKey(node, id), part] as const],
        ),
  )
  return { said, was, last: was, others: all.slice(1), parts: new Map(parts) }
}

function changedIn(was: string, now: string) {
  const most = Math.min(was.length, now.length)
  let from = 0
  while (from < most && was[from] === now[from]) from += 1
  let kept = 0
  while (kept < most - from && was[was.length - 1 - kept] === now[now.length - 1 - kept]) kept += 1
  return { from, to: was.length - kept, end: now.length - kept }
}

export function reworded(text: doom.Text, chars: string): doom.Text {
  const { from, to, end } = changedIn(text.chars, chars)
  return doom.replaceRange(text, from, to, chars.slice(from, end))
}

function placesOf(chars: string, words: string): readonly number[] {
  const places: number[] = []
  for (let at = chars.indexOf(words); at !== -1; at = chars.indexOf(words, at + 1)) places.push(at)
  return places
}

const spelled = (letter: string | undefined) => letter !== undefined && /[\p{L}\p{N}]/u.test(letter)
const inWord = (chars: string, at: number) => spelled(chars[at - 1]) && spelled(chars[at])

function partIn(part: Part, was: string, now: string): Part {
  const start = placesOf(was, part.words)[(part.nth ?? 1) - 1]
  if (start === undefined || was === now) return part
  const { from, to, end } = changedIn(was, now)
  const past = (at: number) => at + end - to
  const stop = start + part.words.length
  if (stop > from && start < to && placesOf(now, part.words).length >= (part.nth ?? 1)) return part
  let first = start <= from ? start : start >= to ? past(start) : from
  let last = stop >= to ? past(stop) : stop <= from ? stop : end
  while (!inWord(was, start) && inWord(now, first)) first -= 1
  while (!inWord(was, stop) && inWord(now, last)) last += 1
  const said = now.slice(first, last)
  const words = said.trim()
  if (words === "") return part
  const nth = placesOf(now, words).indexOf(first + said.indexOf(words)) + 1
  return nth === 1 ? { words } : { words, nth }
}

export function wordsWritten(view: doom.Doom, typed: Typed, chars: string): readonly doom.Write[] {
  const motions = new Map<doom.NodeId, doom.Motion>()
  const turned = (node: doom.NodeId, change: (move: doom.Move) => doom.Move) => {
    const motion = motions.get(node) ?? motionOf(view, node)
    if (motion !== undefined) motions.set(node, { ...motion, moves: motion.moves.map(change) })
  }
  const heard = typed.others.filter(
    (other) => doom.isLive(view.nodes.get(other.node)) && charsOf(view, other) === typed.last,
  )
  const texts = [typed.said, ...heard].flatMap(({ node, move: turn }): doom.Write[] => {
    if (turn !== undefined) {
      turned(node, (move) =>
        move.id === turn.id ? { ...move, [turn.side]: { ...move[turn.side], text: chars } } : move,
      )
      return []
    }
    turned(node, (move) => {
      const part = typed.parts.get(partKey(node, move.id))
      return part === undefined ? move : { ...move, part: partIn(part, typed.was, chars) }
    })
    const text = wordsOf(view, node)
    if (text === undefined || text.chars === chars) return []
    return [{ node, prop: "text", value: reworded(text, chars) }]
  })
  const moves = [...motions].flatMap(([node, value]): doom.Write[] =>
    doom.sameValue(value, motionOf(view, node)) ? [] : [{ node, prop: "motion", value }],
  )
  return [...texts, ...moves]
}

export function wordsLeft(view: doom.Doom, typed: Typed): readonly doom.Write[] {
  if (typed.said.move !== undefined) return wordsWritten(view, typed, "")
  return [typed.said, ...typed.others].flatMap((said): doom.Write[] =>
    said.move === undefined && doom.isLive(view.nodes.get(said.node)) && [typed.last, ""].includes(charsOf(view, said)!)
      ? [{ node: said.node, prop: "parent", value: null }]
      : [],
  )
}

export function wordsAt(view: doom.Doom, cut: LayersCut, beat: number) {
  const said = new Map<string, Said>()
  const writes = doom.descendantsOf(view, cut.slide).flatMap(({ id }): doom.Write[] => {
    const text = wordsOf(view, id)
    const now = text === undefined ? undefined : saidAt(view, cut, id, beat)
    const chars = now?.move === undefined ? undefined : charsOf(view, now)
    if (chars === undefined) return []
    said.set(id, now!)
    return [{ node: id, prop: "text", value: reworded(text!, chars) }]
  })
  const author: doom.Author = { kind: "person", id: "words" }
  return { said, view: writes.length === 0 ? view : doom.viewOf(view, [{ once: "words", author, writes }]) }
}
