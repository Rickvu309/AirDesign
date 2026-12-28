import type { Resolved } from "@airdesign/doom"
import { resting } from "../motion.js"
import { posed } from "../posed.js"
import type { Out as ShotOut } from "../shot.js"
import { appears } from "./camera.js"
import { pathsIn, placeOf, type Where } from "./stand.js"
import type { Moves, Span, Spans } from "./when.js"

type Out = { readonly layer: string; readonly from: number; readonly to: number }

export function framesAt(out: readonly ShotOut[], path: readonly Resolved[], beat: number) {
  const isOut = ({ id }: Resolved) =>
    out.some(({ layer, from, to = Infinity }) => layer === id && beat >= from && beat < to)
  const free = path.findLastIndex(isOut)
  return { isOut: free >= 0, frames: path.slice(Math.max(0, free), -1).filter(({ clip }) => clip) }
}

const nearly = 1
const places = ["x", "y", "w", "h", "scale", "on", "as"] as const

type Standing = {
  readonly paths: ReturnType<typeof pathsIn>
  readonly motion: Moves
  readonly spans: Spans
  readonly where: Where
  readonly beats: number
}

export function outsOf({ paths, motion, spans, where, beats }: Standing): readonly Out[] {
  const order = [...paths.keys()]
  const spanOf = (layer: string, id: number): Span => spans.get(layer)!.get(id)!
  const framesOf = (layer: string) =>
    paths
      .get(layer)!
      .slice(0, -1)
      .filter((node: Resolved) => node.clip)
  const isFree = (layer: string) => framesOf(layer).length === 0

  function isHome(layer: string, beat: number): boolean {
    const { node, matrix, parent } = where(layer, beat)!
    const [now, own] = [placeOf({ node, matrix }), placeOf(posed(paths.get(layer)!.at(-1)!, resting, parent))]
    return [now.x - own.x, now.y - own.y].every((far) => Math.abs(far) <= nearly)
  }

  function homeFrom(layer: string, end: number): number {
    const lands = motion[layer]!.moves.filter(({ from, to, steps = [] }) =>
      [from, to, ...steps].some((pose) => pose !== undefined && places.some((name) => pose[name] !== undefined)),
    )
      .map(({ id }) => spanOf(layer, id).end)
      .filter((each) => each >= end)
      .toSorted((one, other) => one - other)
    return lands.find((each) => each < beats && isHome(layer, each)) ?? beats
  }

  const pointers = order.filter((layer) =>
    motion[layer]?.moves.some(
      (move) =>
        move.press === true || [move.from, move.to, ...(move.steps ?? [])].some((pose) => pose?.on !== undefined),
    ),
  )
  const arrivals = order.flatMap((layer) => {
    const starts = motion[layer]?.moves.filter(appears).map(({ id }) => spanOf(layer, id).start) ?? []
    return starts.length === 0 || !isFree(layer) ? [] : [{ layer, start: Math.min(...starts) }]
  })

  return Object.entries(motion).flatMap(([layer, { moves }]) =>
    moves.flatMap((move): Out[] => {
      if (move.out !== true || !paths.has(layer)) return []
      const { start, end } = spanOf(layer, move.id)
      const to = homeFrom(layer, end)
      const isAbove = (other: string) =>
        order.indexOf(other) > order.indexOf(layer) &&
        isFree(other) &&
        !paths.get(other)!.some(({ id }) => id === layer)
      const later = arrivals.filter((each) => isAbove(each.layer) && each.start >= end && each.start < to)
      const isWithin = (other: string) =>
        later.some((each) => each.layer !== other && paths.get(other)!.some(({ id }) => id === each.layer))
      return [
        { layer, from: start, to },
        ...later.filter((each) => !isWithin(each.layer)).map((each) => ({ layer: each.layer, from: each.start, to })),
        ...pointers.filter(isAbove).map((pointer) => ({ layer: pointer, from: start, to })),
      ]
    }),
  )
}
