import * as doom from "@airdesign/doom"

import { readsIn, spanOf } from "../acts/when.js"
import { movesUnder, writeMotion } from "../film-moves.js"
import { wrongIn } from "../film-photos.js"
import { flatShot, writeTiming } from "../film-timing.js"
import { defineOperation } from "../operation.js"

export const shift = defineOperation({
  name: "shift",
  fields: ["shot", "from", "by"],
  writes: true,
  product: "motion",
  guide: "film-moves",
  example: "shift({ shot: slide, from: 0, by: 1 })",
  run: (at, { shot, from = 0, by }) =>
    at.allOrNothing(async () => {
      const [target, { camera, ...timing }] = flatShot(at, shot)
      if (typeof from !== "number" || typeof by !== "number" || !Number.isInteger(by * 2))
        return wrongIn(at)("by", "Give from, a beat, and by, how many beats later (or earlier, below 0), in halves.")
      const beats = Math.max(0.5, timing.beats + by)
      if (beats > 256) wrongIn(at)("by", "A shot lasts at most 256 beats.")
      const later = (beat: number) => (beat < from ? beat : Math.max(0, beat + by))
      const comesIn = ({ at: start = 0, from: pose }: doom.Move) =>
        start === 0 && pose?.as !== undefined && doom.slideOf(at.view, pose.as) !== target
      const reads = readsIn(at.view)
      const goes = (layer: doom.NodeId, move: doom.Move) => {
        const { start } = spanOf(reads, layer, move)
        return comesIn(move) ? 0 : later(start) - start
      }
      const moved = (layer: doom.NodeId, move: doom.Move): doom.Move => {
        const mark = move.with ?? move.after ?? move.before
        if (mark !== undefined) {
          const other = reads.motionOf(mark.layer).moves.find(({ id }) => id === mark.move)
          const far = other === undefined ? 0 : goes(layer, move) - goes(mark.layer, other)
          return far === 0 ? move : { ...move, plus: (move.plus ?? 0) + far }
        }
        if (comesIn(move)) return move
        const [{ at: start = 0, plus = 0 }, { plus: _plus, ...rest }] = [move, move]
        const next = later(start + plus)
        return next === start + plus ? move : { ...rest, at: next }
      }
      const layers = movesUnder(at.view, target)
      if (layers.length > 0)
        await writeMotion(
          at,
          layers.map(([layer, motion]) => [
            layer,
            { ...motion, moves: motion.moves.map((move) => moved(layer, move)) },
          ]),
        )
      const looks = camera?.map((look) =>
        (look.with ?? look.after ?? look.before) === undefined ? { ...look, at: later(look.at) } : look,
      )
      await writeTiming(at, target, { ...timing, beats, ...(looks === undefined ? {} : { camera: looks }) })
      return { beats }
    }),
})
