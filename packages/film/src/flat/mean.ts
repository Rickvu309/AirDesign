import type { Layer, Region, Sheets } from "./brush.js"
import { average } from "./effects.js"

export type Moment = { readonly open: number; readonly close: number; readonly most: number }

const apart = 1.5
const careful = 32
export const noticed = 0.4

export const inHaste = ({ most }: Moment) => most > 1 && most < careful

export const stepsFor = (travel: number, most: number) =>
  travel >= noticed
    ? 2 ** Math.min(Math.floor(Math.log2(Math.max(1, most))), Math.max(2, Math.ceil(Math.log2(travel / apart))))
    : 1

export function meaner(pool: Sheets) {
  return function mean(
    region: Region,
    steps: number,
    { open, close }: Moment,
    draw: (into: Layer, beat: number) => void,
  ) {
    const over = (from: number, count: number): Layer => {
      if (count === 1) {
        const one = pool.take(region)
        draw(one, open + ((close - open) * (from + 0.5)) / steps)
        return one
      }
      const [early, late] = [over(from, count / 2), over(from + count / 2, count / 2)]
      average(early, late, 0.5)
      pool.give(late)
      return early
    }
    return over(0, steps)
  }
}
