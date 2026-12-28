import { type Region } from "../brush.js"
import { around, cornersIn, overlap } from "../geometry.js"
import type { Places } from "./places.js"
import { holds, platesIn } from "./plates.js"
import type { Staged } from "./staged.js"

export type Brief = { readonly layer: string; readonly beat: number; readonly why: "ends" | "leaves" }

const given = { seconds: 0.15, shown: 0.3, faded: 0.35, left: 0.6, free: 0.2, near: 0.02 } as const
const spots = [0.14, 0.47, 0.81].flatMap((x) => [0.18, 0.46, 0.83].map((y) => ({ x, y })))

export function touchedBy(
  { directed, plan }: Staged,
  { by, on, move: pressing, at }: Staged["plan"]["presses"][number],
) {
  if (by !== on) return on
  const { moves } = directed.motion[by]!
  if (moves.some((move) => move.id === pressing && move.press === "own")) return by
  const goals = moves.flatMap(({ id, to, steps = [] }) => {
    const { start } = plan.spans.get(by)!.get(id)!
    const goal = [to, ...steps].findLast((pose) => (pose?.on ?? pose?.x ?? pose?.y) !== undefined)
    return goal === undefined || start > at ? [] : [{ start, goal: goal.on }]
  })
  return goals.toSorted((one, other) => one.start - other.start).at(-1)?.goal
}

export function briefsIn(staged: Staged, places: Places, bpm: number, cutsTo: Places | undefined): readonly Brief[] {
  const { shot, presses, spans } = staged.plan
  if (presses.length === 0) return []
  const { mover, placeAt, standAt, beats, tall } = places
  const { all, clipsOf, platesAt } = platesIn(staged, places)
  const least = (given.seconds * bpm) / 60
  const paths = new Map(all.map((layer) => [layer.id, layer]))
  const isWithin = (id: string, holder: string) => paths.get(id)!.path.some((node) => node.id === holder)

  function shownAt(layer: string, beat: number, pointer: string) {
    const { opacity, letter: _, ...area } = placeAt(layer, beat)
    const own = paths.get(layer)!
    const frames = [{ x: 0, y: 0, w: 1, h: tall }, ...clipsOf(own, beat).map(around)]
    const { w, h } = frames.reduce<Region>(overlap, area)
    const { found, matrix } = standAt(layer, beat)
    const isOver = (id: string) => {
      const path = paths.get(id)!.path
      const parts = path.findIndex((node, level) => node.id !== own.path[level]?.id)
      const [theirs, mine] = [path[parts], own.path[parts]]
      if (theirs === undefined || mine === undefined) return false
      const higher = mover.now(theirs.id, beat).lift - mover.now(mine.id, beat).lift
      return higher === 0 ? paths.get(theirs.id)!.at > paths.get(mine.id)!.at : higher > 0
    }
    const over = platesAt(beat).filter(({ id }) => isOver(id) && !isWithin(id, pointer))
    const free = spots.filter(({ x, y }) => {
      const { box } = found.node
      const [point] = cornersIn(matrix, { x: x * box.w, y: y * box.h, w: 0, h: 0 })
      return !over.some(({ quads }) => quads.every((quad) => holds(quad, point!)))
    })
    const share = (w * h) / Math.max(1e-9, area.w * area.h)
    return { area, opacity, size: w * h, share, free: free.length / spots.length }
  }

  function goesOn(layer: string, beat: number): boolean {
    if (cutsTo === undefined) return true
    const stood = [Math.max(0, beat - least), beat].map((at) => placeAt(layer, at))
    return [...cutsTo.paths.keys()].some((id) => {
      const next = cutsTo.placeAt(id, 0)
      const isThere = (was: Region) =>
        Math.hypot(next.x - was.x, next.y - was.y, next.w - was.w, next.h - was.h) <= given.near
      return next.opacity >= given.shown && stood.some(isThere)
    })
  }

  return presses.flatMap((press): readonly Brief[] => {
    const layer = touchedBy(staged, press)
    if (layer === undefined || !paths.has(layer) || spans.get(press.by)!.get(press.move)!.start >= shot.beats) return []
    const beat = Math.min(press.at, beats)
    const [was, at] = [Math.max(0, beat - least), beat].map((each) => shownAt(layer, each, press.by))
    const before = was!.opacity * was!.share * was!.free > at!.opacity * at!.share * at!.free ? was! : at!
    if (before.opacity * before.share * before.free < given.shown) return []
    if (beat + least > beats) return goesOn(layer, beat) ? [] : [{ layer, beat, why: "ends" }]
    const after = shownAt(layer, beat + least, press.by)
    const leaves =
      after.opacity < given.faded * before.opacity ||
      (after.share < given.left * before.share && after.size < given.left * before.size) ||
      after.free < given.free * before.free
    return leaves ? [{ layer, beat, why: "leaves" }] : []
  })
}
