import * as doom from "@airdesign/doom"

import { readsIn, spanOf } from "../acts/when.js"
import { movesUnder, writeMotion } from "../film-moves.js"
import { wrongIn } from "../film-photos.js"
import { flatShot, wholeLength, writeTiming } from "../film-timing.js"
import { defineOperation } from "../operation.js"

type Step = NonNullable<doom.Move["steps"]>[number]
type Layers = readonly (readonly [doom.NodeId, doom.Motion])[]

const rounds = 12

function rests(steps: readonly Step[], index: number): boolean {
  const { at: _at, feel: _feel, ...pose } = steps[index]!
  const before = Object.assign({}, ...steps.slice(0, index)) as Readonly<Record<string, unknown>>
  return index > 0 && Object.entries(pose).every(([field, value]) => doom.sameValue(before[field], value))
}

function rested(move: doom.Move, start: number, from: number, by: number): doom.Move {
  const { steps } = move
  if (steps === undefined || (move.repeat ?? 0) > 0 || move.before !== undefined || start >= from) return move
  const waits = steps.findIndex(({ at }, index) => start + at >= from && start + (steps[index - 1]?.at ?? 0) < from)
  if (waits < 0 || !rests(steps, waits)) return move
  const more = Math.max(by, steps[waits - 1]!.at - steps[waits]!.at)
  return { ...move, steps: steps.map((step, index) => (index < waits ? step : { ...step, at: step.at + more })) }
}

function withRests(view: doom.Doom, was: Layers, shifted: Layers, from: number, by: number): Layers {
  const starts = (layers: Layers) => {
    const now = new Map(layers)
    const reads = { ...readsIn(view), motionOf: (layer: doom.NodeId) => now.get(layer) ?? { moves: [] } }
    return layers.map(([layer, { moves }]) => moves.map((move) => spanOf(reads, layer, move).start))
  }
  const before = starts(was)
  let layers = shifted
  for (let round = 0; round < rounds; round++) {
    const after = starts(layers)
    const next = shifted.map(([layer, motion], one): Layers[number] => {
      const moves = motion.moves.map((move, two) => {
        const start = before[one]![two]!
        return Math.abs(after[one]![two]! - start) < 1e-6 ? rested(move, start, from, by) : move
      })
      return [layer, { ...motion, moves }]
    })
    if (doom.sameValue(next, layers)) break
    layers = next
  }
  return layers
}

export const shift = defineOperation({
  name: "shift",
  fields: ["shot", "from", "by"],
  writes: true,
  product: "motion",
  guide: "film-moves",
  example: "shift({ shot: slide, from: 0, by: 1 })",
  run: (at, { shot, from = 0, by }) =>
    at.allOrNothing(async () => {
      const [target, { camera, sounds, ...timing }] = flatShot(at, shot)
      if (typeof from !== "number" || typeof by !== "number")
        return wrongIn(at)("by", "Give from, a beat, and by, how many beats later (or earlier, below 0).")
      const beats = Math.max(0.5, wholeLength(timing.beats + by))
      if (beats > 256) wrongIn(at)("by", "A shot lasts at most 256 beats.")
      const later = (beat: number) => (beat < from ? beat : Math.max(0, Number((beat + by).toFixed(3))))
      const comesIn = ({ at: start = 0, from: pose }: doom.Move) =>
        start === 0 && pose?.as !== undefined && doom.slideOf(at.view, pose.as) !== target
      const started = <Timed extends { readonly at?: number; readonly plus?: number }>(timed: Timed): Timed => {
        const [{ at: start = 0, plus = 0 }, { plus: _plus, ...rest }] = [timed, timed]
        const next = later(start + plus)
        return next === start + plus ? timed : ({ ...rest, at: next } as Timed)
      }
      const moved = (move: doom.Move): doom.Move =>
        (move.with ?? move.after ?? move.before) !== undefined || comesIn(move) ? move : started(move)
      const layers = movesUnder(at.view, target)
      if (layers.length > 0)
        await writeMotion(
          at,
          withRests(
            at.view,
            layers,
            layers.map(([layer, motion]) => [layer, { ...motion, moves: motion.moves.map(moved) }]),
            from,
            by,
          ),
        )
      const moment = (look: NonNullable<doom.Timing["camera"]>[number]) =>
        (look.with ?? look.after ?? look.before) === undefined ? { ...look, at: later(look.at) } : look
      const looks = camera?.map(moment)
      const shapes = Object.entries(timing.shapes ?? {}).map(([shape, own]) => [
        shape,
        own.camera === undefined ? own : { ...own, camera: own.camera.map(moment) },
      ])
      const turns = timing.ground?.turns?.map((turn) => (turn.after === undefined ? started(turn) : turn))
      await writeTiming(at, target, {
        ...timing,
        beats,
        ...(looks === undefined ? {} : { camera: looks }),
        ...(sounds === undefined ? {} : { sounds: sounds.map((one) => (one.at === undefined ? one : started(one))) }),
        ...(turns === undefined ? {} : { ground: { ...timing.ground!, turns } }),
        ...(shapes.length === 0 ? {} : { shapes: Object.fromEntries(shapes) }),
      })
      return { beats }
    }),
})
