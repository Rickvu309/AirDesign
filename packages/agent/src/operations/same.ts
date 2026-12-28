import * as doom from "@airdesign/doom"

import { motionOf } from "../film-marks.js"
import { feelOf, layerIn, nextMoveId, writeMotion } from "../film-moves.js"
import { wrongIn } from "../film-photos.js"
import { defineOperation } from "../operation.js"

const all = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : [value])

export const same = defineOperation({
  name: "same",
  fields: ["from", "to", "at", "every", "for", "feel"],
  writes: true,
  product: "motion",
  guide: "film-moves",
  example:
    "const [one, two] = get().shots.map(({ id }) => get({ target: id }).children[0])\nsame({ from: one, to: two })",
  run: async (at, { from, to, at: start = 0, every = 0, for: long = 1, feel = "guided" }) => {
    const wrong = wrongIn(at)
    const [olds, news] = [
      all(from).map((each) => layerIn(at, each, "from")),
      all(to).map((each) => layerIn(at, each, "to")),
    ]
    if (olds.length !== news.length || new Set(news).size !== news.length)
      return wrong("to", "Give from and to as many layers each, in the same order, and each layer of to once.")
    if (typeof start !== "number" || typeof every !== "number")
      return wrong("at", "Give at, the beat the first one leaves, and every, the beats between them, as numbers.")
    const shots = doom.slidesOf(at.view).map(({ id }) => id)
    const shotOf = (id: doom.NodeId) => shots.indexOf(doom.slideOf(at.view, id)!)
    const written = news.map((card, index) => {
      const button = olds[index]!
      if (shotOf(card) !== shotOf(button) + 1)
        wrong("to", "Give a layer of the shot that comes right after the shot of from.")
      const motion = motionOf(at.view, card)
      const carried = (move: doom.Move) => move.from?.as !== undefined && shotOf(move.from.as) !== shotOf(card)
      const id = motion.moves.find(carried)?.id ?? nextMoveId(at, card)
      const move = {
        id,
        at: Math.round((start + index * every) * 1_000) / 1_000,
        for: long,
        feel: feelOf(at, "feel", feel),
        from: { as: button },
      } as doom.Move
      return [card, { ...motion, moves: [move, ...motion.moves.filter((each) => !carried(each))] }] as const
    })
    await writeMotion(at, written)
    const handles = written.map(([layer, { moves }]) => ({ layer, move: moves[0]!.id }))
    return Array.isArray(to) ? handles : handles[0]
  },
})
