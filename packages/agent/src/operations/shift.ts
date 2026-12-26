import * as doom from "@airdesign/doom"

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
      const [target, { camera, sounds, ...timing }] = flatShot(at, shot)
      if (typeof from !== "number" || typeof by !== "number" || !Number.isInteger(by * 2))
        return wrongIn(at)("by", "Give from, a beat, and by, how many beats later (or earlier, below 0), in halves.")
      const beats = Math.max(0.5, timing.beats + by)
      if (beats > 256) wrongIn(at)("by", "A shot lasts at most 256 beats.")
      const later = (beat: number) => (beat < from ? beat : Math.max(0, beat + by))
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
          layers.map(([layer, motion]) => [layer, { ...motion, moves: motion.moves.map(moved) }]),
        )
      const looks = camera?.map((look) =>
        (look.with ?? look.after ?? look.before) === undefined ? { ...look, at: later(look.at) } : look,
      )
      const turns = timing.ground?.turns?.map((turn) => (turn.after === undefined ? started(turn) : turn))
      await writeTiming(at, target, {
        ...timing,
        beats,
        ...(looks === undefined ? {} : { camera: looks }),
        ...(sounds === undefined ? {} : { sounds: sounds.map((one) => (one.at === undefined ? one : started(one))) }),
        ...(turns === undefined ? {} : { ground: { ...timing.ground!, turns } }),
      })
      return { beats }
    }),
})
