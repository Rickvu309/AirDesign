import type { Px } from "../model/paint.js"

export type InlineBox = { readonly size: Px; readonly ascent: number; readonly descent: number }

const paintRoot: InlineBox = { size: 16, ascent: 1.005, descent: 0.295 }

export function lineBaseline(boxes: readonly InlineBox[], height: Px): Px {
  let baseline = -Infinity
  for (const { size, ascent, descent } of [paintRoot, ...boxes]) {
    let above = Math.round(ascent * size)
    let below = Math.round(descent * size)
    if (below < descent * size && above >= 1) {
      above -= 1
      below += 1
    }
    baseline = Math.max(baseline, above + Math.floor((height - above - below) / 2))
  }
  return baseline
}
