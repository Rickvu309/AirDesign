import type * as doom from "@airdesign/doom"

import { handleOf, motionOf } from "../film-marks.js"
import { changeMove, layerIn, moveFields, writeMotion } from "../film-moves.js"
import { wrongIn } from "../film-photos.js"
import { madeMoves } from "../film-rows.js"
import { defineOperation, targeted } from "../operation.js"

export const animate = defineOperation({
  name: "animate",
  fields: ["target", "targets", "depth", "plays", "show", "hide", "leave", ...moveFields],
  writes: true,
  product: "motion",
  guide: "film-moves",
  example: "animate({ target: get({ target: slide }).children[0], at: 1, from: { y: 40, opacity: 0 } })",
  run: async (at, fields) => {
    const { targets, depth, plays, ...asked } = targeted(fields)
    const listed = targets as readonly unknown[]
    const all = asked.leave === undefined ? listed : listed.map((each) => handleOf(each)?.layer ?? each)
    if (all.length === 0) return wrongIn(at)("target", "Name the layer to move.")
    const beside = { ...(depth === undefined ? {} : { depth }), ...(plays === undefined ? {} : { plays }) }
    const handle = handleOf(all[0])
    if (handle !== undefined) {
      if (all.length > 1) wrongIn(at)("targets", "Change one move at a time. To move them all anew, give the layers.")
      await changeMove(at, handle, asked, beside)
      return handle
    }
    const layers = [...new Set(all.map((target) => layerIn(at, target)))]
    const made = Object.keys(asked).length === 0 ? [] : await madeMoves(at, layers, asked)
    const written = layers.map((layer, index) => {
      const motion = motionOf(at.view, layer)
      const next = { ...motion, ...beside } as doom.Motion
      const [, move] = made[index] ?? []
      return [layer, move === undefined ? next : { ...next, moves: [...motion.moves, move] }] as const
    })
    await writeMotion(at, written)
    const handles = made.map(([layer, { id }]) => ({ layer, move: id }))
    return handles.length === 1 ? handles[0] : handles
  },
})
