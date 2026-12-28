import type { Box } from "../photo-wire.ts"
import { isCaret, type Pointers } from "./pointer.ts"
import { around, changed, patchesIn, type Reel } from "./reel.ts"

type Run = { readonly from: number; readonly to: number }
export type Touch = { readonly at: number; readonly box: Box }

const reach = 15
const leastCells = 8
const rest = 3
const small = 0.6
const larger = 6
const mostTouches = 8

const cut = ({ width, height, rate, frames }: Reel, { x, y, w, h }: Box, at: readonly number[]) => {
  const [left, top] = [Math.max(0, x - reach), Math.max(0, y - reach)]
  const [right, low] = [Math.min(width, x + w + reach), Math.min(height, y + h + reach)]
  const part = { width: right - left, height: low - top, rate }
  const pieces = at.map((frame) => {
    const piece = new Uint8Array(part.width * part.height)
    for (let row = 0; row < part.height; row += 1) {
      const from = (top + row) * width + left
      piece.set(frames[frame]!.subarray(from, from + part.width), row * part.width)
    }
    return piece
  })
  return { left, top, reel: { ...part, frames: pieces } }
}

export function touchedIn(reel: Reel, { at: pointers, moving }: Pointers, runs: readonly Run[]): Touch[] {
  const found: Touch[] = []
  for (let step = rest; step + rest < reel.frames.length && found.length < mostTouches; step += 1) {
    const pointer = pointers[step]
    if (!runs.some(({ from, to }) => step - rest >= from && step + rest <= to)) continue
    if (pointer == null || moving.slice(step - rest + 1, step + rest + 1).includes(true)) continue
    const { left, top, reel: near } = cut(reel, pointer, [step - 2, step - 1, step, step + 1, step + 2, step + rest])
    const [first, , before, after, , last] = near.frames
    if (patchesIn(near, changed(near, before!, after!), 2).length === 0) continue
    const patches = patchesIn(near, changed(near, first!, last!), 2).filter(
      (patch) => patch.count >= leastCells && !isCaret(patch),
    )
    if (patches.length === 0) continue
    const { count: _, ...own } = around(patches)
    const isTouch = own.h < small * pointer.h || own.h > pointer.h + larger || own.w > pointer.w + larger
    if (!isTouch) continue
    found.push({ at: step + 1, box: { ...own, x: own.x + left, y: own.y + top } })
    step += rest
  }
  return found
}
