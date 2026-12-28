import type { Box } from "../photo-wire.ts"
import { isNear, middleOf, type Patch, patchesIn, type Reel } from "./reel.ts"

const largest = 26
const leastCells = 16
const busiest = 600

const isPointer = ({ w, h, count }: Patch) => w >= 4 && w <= largest && h >= 7 && h <= largest && count >= leastCells

export type Pointers = { readonly at: readonly (Box | null)[]; readonly moving: readonly boolean[] }

const alike = (one: Box, other: Box) => Math.abs(one.w - other.w) <= 4 && Math.abs(one.h - other.h) <= 4

function otherEnd(reel: Reel, moved: Uint8Array, end: Box): Box | null {
  const fresh = Uint8Array.from(moved)
  for (let y = end.y; y < end.y + end.h; y += 1) fresh.fill(0, y * reel.width + end.x, y * reel.width + end.x + end.w)
  const own = patchesIn(reel, fresh, 1).filter(isPointer)
  return own.length === 1 && alike(own[0]!, end) ? own[0]! : null
}

export function pointerIn(reel: Reel, moved: readonly Uint8Array[]): Pointers {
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
  const first = seen.findIndex((each) => each !== null)
  if (first < 0) return { at: seen, moving: seen.map(() => false) }
  let last = otherEnd(reel, moved[first - 1]!, seen[first]!) ?? seen[first]!
  const at = seen.map((each, frame) => {
    const from = seen[frame - 1] ?? null
    last = each ?? (from === null ? null : otherEnd(reel, moved[frame - 1]!, from)) ?? last
    return last
  })
  return { at, moving: seen.map((each) => each !== null) }
}

export const isCaret = ({ w, h }: Patch) => w <= 3 && h >= 2 * w

export const withoutPointer = (patches: readonly Patch[], pointers: readonly (Box | null | undefined)[]): Patch[] =>
  patches.filter(
    (patch) =>
      !isCaret(patch) &&
      !pointers.some(
        (pointer) =>
          pointer != null && Math.max(patch.w, patch.h) <= largest + 4 && isNear(patch, middleOf(pointer), 10),
      ),
  )
