import { flashWatch } from "./flash-watch.js"
import { bytesIn, gridFor } from "./glance.js"
import type { Piece, Quality } from "./pieces.js"
import { glancesOf } from "./store.js"

export async function flashesAcross(pieces: readonly Piece[], { width, height }: Quality, fps: number) {
  const grid = gridFor(width, height)
  const bytes = bytesIn(grid)
  const watch = flashWatch(grid, fps)
  for (const { key, frames } of pieces) {
    const glances = await glancesOf(key)
    if (glances === null || glances.length < frames * bytes) watch.miss(frames)
    else for (let frame = 0; frame < frames; frame++) watch.add(glances.subarray(frame * bytes, (frame + 1) * bytes))
  }
  return watch.end()
}
