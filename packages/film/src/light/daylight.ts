import type { Shot } from "../film.js"
import { clamp, mix } from "../pose/numbers.js"
import type { Stage } from "./show.js"
import { aim } from "./studio.js"

const soft = 0.24
const hardest = 0.02
const drifts = { from: 0.42, beat: 0.02 }

export function lightOf(
  { actors: [lead], beats, light }: Pick<Shot, "actors" | "beats" | "light">,
  beatOf: (frame: number) => number,
): Pick<Stage, "lamp" | "sky" | "window"> {
  const { az, el, hard, sky = 1, sweep = 0, window = lead.clone.how === "one" ? 1 : 0 } = light
  const open = window * clamp((hard - 0.5) * 2)
  return {
    lamp: {
      toward: (frame) => aim(az + sweep * clamp(beatOf(frame) / beats), el),
      wide: mix(soft, hardest, hard),
    },
    sky,
    window: (frame) => ({ open, at: drifts.from + drifts.beat * beatOf(frame) }),
  }
}
