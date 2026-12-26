import { smooth } from "../../pose/numbers.js"
import { noise } from "../../pose/noise.js"
import type { Side } from "../shot.js"
import { steps } from "./colors.js"

export const fine = { w: 144, h: 81 }

const lean = 0.42
const pace = 0.03
const [along, across] = [Math.cos(lean), Math.sin(lean)]

type Place = { readonly x: number; readonly y: number }
const towards: Readonly<Record<Side, (at: Place) => number>> = {
  left: ({ x }) => 1 - x,
  right: ({ x }) => x,
  top: ({ y }) => 1 - y,
  bottom: ({ y }) => y,
}

export function flowed(at: Place, ratio: number, side: Side, beat: number): number {
  const [x, y] = [(at.x - 0.5) * ratio, at.y - 0.5]
  const [u, v] = [x * along - y * across, x * across + y * along]
  const time = beat * pace
  const bend = noise(u * 0.8, v * 0.8 + 7.3, time)
  const fold = noise(u * 0.55 + bend * 0.5 + 3.1, v * 1.5 + bend * 1.1 - time * 0.8, time * 0.7 + 11)
  return smooth(0.08 + 0.72 * towards[side](at) ** 1.6 + fold * 0.75)
}

export function flow(
  colors: Uint8ClampedArray,
  { w, h }: { readonly w: number; readonly h: number },
  side: Side,
  beat: number,
  into: Uint8ClampedArray,
) {
  for (let row = 0; row < fine.h; row += 1)
    for (let column = 0; column < fine.w; column += 1) {
      const at = { x: (column + 0.5) / fine.w, y: (row + 0.5) / fine.h }
      const from = Math.round(flowed(at, w / h, side, beat) * (steps - 1)) * 3
      const to = (row * fine.w + column) * 4
      into[to] = colors[from]!
      into[to + 1] = colors[from + 1]!
      into[to + 2] = colors[from + 2]!
      into[to + 3] = 255
    }
}
