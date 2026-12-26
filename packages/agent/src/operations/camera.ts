import { flatShot, looksFrom, writeTiming } from "../film-timing.js"
import { defineOperation } from "../operation.js"

export const camera = defineOperation({
  name: "camera",
  fields: ["shot", "moves"],
  writes: true,
  product: "motion",
  guide: "film-moves",
  example: "camera({ shot: slide, moves: [{ at: 1, see: get({ target: slide }).children[0], fill: 0.5 }] })",
  run: async (at, { shot, moves }) => {
    const [target, { camera: _was, ...timing }] = flatShot(at, shot)
    const looks = await looksFrom(at, target, moves)
    await writeTiming(at, target, { ...timing, ...(looks.length === 0 ? {} : { camera: looks }) })
  },
})
