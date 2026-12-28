import type { Motion, Move } from "@airdesign/doom"

export type Span = { readonly start: number; readonly end: number }
export type Moves = Readonly<Record<string, Motion>>
export type Fault = {
  readonly why:
    | "gone-layer"
    | "gone-words"
    | "circle"
    | "still-layer"
    | "nothing"
    | "late"
    | "clash"
    | "turn-late"
    | "turn-clash"
    | "no-number"
    | "no-text"
    | "two-pivots"
    | "twice"
    | "no-room"
  readonly layer: string
  readonly move?: number
  readonly names?: string
  readonly other?: number
}
export type Spans = ReadonlyMap<string, ReadonlyMap<number, Span>>

const usual = 1

export function lengthOf({ steps, back = false, repeat = 0, ...move }: Move): { once: number; all: number } {
  const way = move.for ?? usual
  const once = steps === undefined ? way * (back ? 2 : 1) : Math.max(...steps.map(({ at }) => at))
  return { once, all: once * (1 + repeat) }
}

type Marks = Pick<Move, "with" | "after" | "before">

export function startsBy({ with: beside, after }: Marks, each: readonly Span[], long: number): number {
  if (after !== undefined) return Math.max(...each.map(({ end }) => end))
  const first = Math.min(...each.map(({ start }) => start))
  return beside === undefined ? first - long : first
}

export function markedBy(motion: Moves, layer: string, move: Move): readonly Move[] | undefined {
  const mark = move.with ?? move.after ?? move.before
  if (mark === undefined) return undefined
  const own = motion[mark.layer]?.moves ?? []
  if (mark.move !== undefined) return own.filter(({ id }) => id === mark.move)
  return mark.layer === layer ? own.slice(0, own.indexOf(move)) : own
}

export function spansOf(motion: Moves, spread: (layer: string, move: Move) => number, faults: Fault[]): Spans {
  const spans = new Map<string, Map<number, Span>>()
  const asked = new Set<string>()

  function spanOf(layer: string, move: Move): Span {
    const known = spans.get(layer)?.get(move.id)
    if (known !== undefined) return known
    const key = `${layer} ${String(move.id)}`
    if (asked.has(key)) {
      faults.push({ why: "circle", layer, move: move.id })
      return { start: 0, end: 0 }
    }
    asked.add(key)
    const long = lengthOf(move).all + spread(layer, move)
    const start = Math.max(0, startOf(layer, move, long) + (move.plus ?? 0))
    const span = { start, end: start + long }
    spans.set(layer, (spans.get(layer) ?? new Map<number, Span>()).set(move.id, span))
    return span
  }

  function startOf(layer: string, move: Move, long: number): number {
    const [named, mark] = [markedBy(motion, layer, move), move.with ?? move.after ?? move.before]
    if (named === undefined || mark === undefined) return move.at ?? 0
    if (named.length === 0) {
      faults.push({ why: "still-layer", layer, move: move.id, names: mark.layer })
      return 0
    }
    return startsBy(
      move,
      named.map((other) => spanOf(mark.layer, other)),
      long,
    )
  }

  for (const [layer, { moves }] of Object.entries(motion)) for (const move of moves) spanOf(layer, move)
  return spans
}
