import { radians } from "../../pose/numbers.js"
import { type Now, resting } from "../motion.js"
import type { Area } from "../type-pieces.js"

export type Held = { readonly now: Now; readonly area: Area }

const still = ["x", "y", "rotate", "blur", "lift", "scale", "scaleX", "scaleY", "opacity"] as const

export const isResting = (now: Now) => still.every((name) => now[name] === resting[name])

export function together(poses: readonly Held[], { x, y, w, h }: Area): Now {
  const middle = [x + w / 2, y + h / 2] as const
  let [across, down] = middle
  const all = { rotate: 0, blur: 0, lift: 0, scaleX: 1, scaleY: 1, opacity: 1 }
  for (const { now, area } of poses) {
    const pivot = [area.x + area.w * now.pivot[0], area.y + area.h * now.pivot[1]] as const
    const [cos, sin] = [Math.cos(now.rotate * radians), Math.sin(now.rotate * radians)]
    const right = (across - pivot[0]) * now.scale * now.scaleX
    const under = (down - pivot[1]) * now.scale * now.scaleY
    across = pivot[0] + right * cos - under * sin + now.x
    down = pivot[1] + right * sin + under * cos + now.y
    all.rotate += now.rotate
    all.blur += now.blur
    all.lift += now.lift
    all.scaleX *= now.scale * now.scaleX
    all.scaleY *= now.scale * now.scaleY
    all.opacity *= now.opacity
  }
  return { ...resting, ...all, x: across - middle[0], y: down - middle[1] }
}
