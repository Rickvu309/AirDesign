import type { Box } from "../photo-wire.ts"
import { isNear, middleOf, type Patch, patchesIn, type Reel } from "./reel.ts"

const largest = 26
const leastCells = 16
const busiest = 600

const isPointer = ({ w, h, count }: Patch) => w >= 4 && w <= largest && h >= 7 && h <= largest && count >= leastCells

export function pointerIn(reel: Reel, moved: readonly Uint8Array[]): readonly (Box | null)[] {
  const seen = reel.frames.map((_, at) => {
    const [before, after] = [moved[at - 1], moved[at]]
    if (before === undefined || after === undefined) return null
    const own = patchesIn(
      reel,
      before.map((cell, spot) => cell & after[spot]!),
      1,
    )
    if (own.reduce((sum, { count }) => sum + count, 0) >= busiest) return null
    return own.filter(isPointer).toSorted((a, b) => b.count - a.count)[0] ?? null
  })
  let last = seen.find((each) => each !== null) ?? null
  return seen.map((each) => (last = each ?? last))
}

const isCaret = ({ w, h }: Patch) => w <= 3 && h >= 2 * w

export const withoutPointer = (patches: readonly Patch[], pointers: readonly (Box | null | undefined)[]): Patch[] =>
  patches.filter(
    (patch) =>
      !isCaret(patch) &&
      !pointers.some(
        (pointer) =>
          pointer != null && Math.max(patch.w, patch.h) <= largest + 4 && isNear(patch, middleOf(pointer), 10),
      ),
  )
