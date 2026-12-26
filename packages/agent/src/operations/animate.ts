import type * as doom from "@airdesign/doom"

import {
  changeMove,
  handleOf,
  layerIn,
  motionOf,
  moveFields,
  movedFrom,
  namesPlace,
  nextMoveId,
  spotsOf,
  writeMotion,
} from "../film-moves.js"
import { wrongIn } from "../film-photos.js"
import { defineOperation, targeted } from "../operation.js"

export const animate = defineOperation({
  name: "animate",
  fields: ["target", "targets", "depth", "plays", "show", "hide", ...moveFields],
  writes: true,
  product: "motion",
  guide: "film-moves",
  example: "animate({ target: get({ target: slide }).children[0], at: 1, from: { y: 40, opacity: 0 } })",
  run: async (at, fields) => {
    const { targets, depth, plays, ...asked } = targeted(fields)
    const all = targets as readonly unknown[]
    if (all.length === 0) return wrongIn(at)("target", "Name the layer to move.")
    const beside = { ...(depth === undefined ? {} : { depth }), ...(plays === undefined ? {} : { plays }) }
    const handle = handleOf(all[0])
    if (handle !== undefined) {
      if (all.length > 1) wrongIn(at)("targets", "Change one move at a time.")
      await changeMove(at, handle, asked, beside)
      return handle
    }
    const layers = [...new Set(all.map((target) => layerIn(at, target)))]
    const spots = namesPlace(asked) ? await spotsOf(at, layers) : []
    const moves = Object.keys(asked).length > 0
    const handles: { layer: doom.NodeId; move: number }[] = []
    const written = layers.map((layer, index) => {
      const motion = motionOf(at.view, layer)
      const next = { ...motion, ...beside } as doom.Motion
      if (!moves) return [layer, next] as const
      const id = nextMoveId(at, layer)
      const made = { ...movedFrom(at, asked, { layer, move: id, spot: spots[index] }), id } as doom.Move
      handles.push({ layer, move: id })
      return [layer, { ...next, moves: [...motion.moves, made] }] as const
    })
    await writeMotion(at, written)
    return handles.length === 1 ? handles[0] : handles
  },
})
