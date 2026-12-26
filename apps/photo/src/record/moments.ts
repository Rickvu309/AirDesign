import type { Box } from "../photo-wire.ts"
import { pointerIn, withoutPointer } from "./pointer.ts"
import { around, changed, isNear, type Patch, patchesIn, type Reel, type Spot, tipOf } from "./reel.ts"
import { scrolledBy } from "./scroll.ts"

export type Still = { readonly from: number; readonly to: number; readonly like: number | null }
export type Event = {
  readonly from: number
  readonly to: number
  readonly did: "typed" | "scrolled" | "changed"
  readonly box: Box
  readonly by: number
  readonly pointer: Spot | null
  readonly pressed: Box | null
  readonly waited: Box | null
}
export type Moments = {
  readonly stills: readonly Still[]
  readonly events: readonly Event[]
  readonly pointers: readonly (Box | null)[]
}
type Run = { readonly from: number; readonly to: number }

const leastCells = 8
const stillFor = 0.33
const oneLine = 26
const pause = 1.5
const reach = 3
const pageLike = { w: 100, h: 60 }
const button = { w: 160, h: 80 }

export function momentsIn(reel: Reel): Moments {
  const { frames, rate } = reel
  const moved = frames.slice(1).map((frame, at) => changed(reel, frames[at]!, frame))
  const pointers = pointerIn(reel, moved)
  const acts = moved.map((cells, at) => withoutPointer(patchesIn(reel, cells, 2), pointers.slice(at, at + 3)))
  const between = (a: number, b: number) =>
    withoutPointer(patchesIn(reel, changed(reel, frames[a]!, frames[b]!), 6), [pointers[a], pointers[b]]).filter(
      ({ count }) => count >= leastCells,
    )

  const quiet: Run[] = []
  let from = 0
  for (let at = 0; at <= acts.length; at += 1) {
    if (at < acts.length && acts[at]!.length === 0) continue
    if (at - from >= stillFor * rate) quiet.push({ from, to: at })
    from = at + 1
  }
  const runs: Run[] = []
  for (const run of quiet) {
    const last = runs.at(-1)
    if (last !== undefined && between(last.to, run.from).length === 0)
      runs.splice(-1, 1, { from: last.from, to: run.to })
    else runs.push(run)
  }

  const writes = (patches: readonly Patch[]) => {
    const { w, h } = around(patches)
    return h <= oneLine && w > h / 4
  }
  const sameLine = (one: Patch, other: Patch) =>
    Math.abs(one.y - other.y) < 8 && Math.min(one.x + one.w, other.x + other.w) - Math.max(one.x, other.x) > -30
  for (let at = 1; at < runs.length - 1; at += 1) {
    const [before, run, after] = [runs[at - 1]!, runs[at]!, runs[at + 1]!]
    const [one, other] = [between(before.to, run.from), between(run.to, after.from)]
    if (one.length === 0 || other.length === 0 || run.to - run.from >= pause * rate) continue
    if (!writes(one) || !writes(other) || !sameLine(around(one), around(other))) continue
    runs.splice(at, 1)
    at -= 1
  }

  const pressedAt = (at: number, spot: Spot | null): Box | null =>
    (spot === null ? [] : acts.slice(Math.max(0, at - 1), at + Math.ceil(rate / 2)).flat()).find(
      (patch) =>
        patch.w > oneLine && patch.h > 12 && patch.w < button.w && patch.h < button.h && isNear(patch, spot!, reach),
    ) ?? null
  const waitedIn = (steps: readonly Patch[][], spot: Spot | null): Box | null => {
    const small = steps
      .filter((step) => step.length > 0)
      .slice(4)
      .filter((step) => {
        const { w, h } = around(step)
        return w < 90 && h < 60 && !step.some((patch) => spot !== null && patch.w < 30 && isNear(patch, spot, 10))
      })
    return small.length > 4 ? around(small.flat()) : null
  }

  const events = runs.slice(1).map((run, at): Event => {
    const before = runs[at]!
    const found = between(before.to, run.from)
    const box = around(found)
    const [first, last] = [frames[before.to]!, frames[run.from]!]
    const typed = writes(found) && run.from - before.to > rate / 2
    const by = !typed && box.w > pageLike.w && box.h > pageLike.h ? scrolledBy(reel, first, last, box) : 0
    const pointer = pointers[before.to] ?? null
    const spot = pointer === null ? null : tipOf(pointer)
    return {
      from: before.to,
      to: run.from,
      did: typed ? "typed" : by === 0 ? "changed" : "scrolled",
      box,
      by,
      pointer: spot,
      pressed: typed || by !== 0 ? null : pressedAt(before.to, spot),
      waited: typed ? null : waitedIn(acts.slice(before.to, run.from), spot),
    }
  })
  const stills = runs.map((run, at): Still => {
    const like = runs.slice(0, at).findIndex(({ to }) => between(to, run.to).length === 0)
    return { ...run, like: like < 0 ? null : like }
  })
  return { stills, events, pointers }
}
