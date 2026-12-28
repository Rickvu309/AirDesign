import type { Box } from "../photo-wire.ts"
import { pointerIn, withoutPointer } from "./pointer.ts"
import {
  around,
  changed,
  differsMore,
  isNear,
  middleOf,
  type Patch,
  patchesIn,
  type Reel,
  type Spot,
  tipOf,
} from "./reel.ts"
import { scrolledBy } from "./scroll.ts"
import { type Touch, touchedIn } from "./touched.ts"

export type Still = { readonly from: number; readonly to: number; readonly like: number | null }
export type Event = {
  readonly from: number
  readonly to: number
  readonly did: "typed" | "scrolled" | "changed"
  readonly box: Box
  readonly by: number
  readonly pointer: Spot | null
  readonly pressed: Box | null
  readonly lit: Box | null
  readonly waited: Box | null
}
export type Moments = {
  readonly stills: readonly Still[]
  readonly events: readonly Event[]
  readonly touches: readonly Touch[]
  readonly pointers: readonly (Box | null)[]
}
type Run = { readonly from: number; readonly to: number }

const leastCells = 8
const stillFor = 0.33
const oneLine = 26
const pause = 1.5
const reach = 3
const rested = 3
const solid = 0.85
const leastSteps = 3
const fewLetters = 40
const mostUnderPointers = 6_000
const pageLike = { w: 100, h: 60 }
const button = { w: 160, h: 80 }

export function momentsIn(reel: Reel): Moments {
  const { frames, rate } = reel
  const moved = frames.slice(1).map((frame, at) => changed(reel, frames[at]!, frame))
  const pointing = pointerIn(reel, moved)
  const pointers = pointing.at
  const acts = moved.map((cells, at) => withoutPointer(patchesIn(reel, cells, 2), pointers.slice(at, at + 3)))
  const between = (a: number, b: number) =>
    withoutPointer(patchesIn(reel, changed(reel, frames[a]!, frames[b]!), 6), [pointers[a], pointers[b]]).filter(
      ({ count }) => count >= leastCells,
    )

  const isSame = (a: number, b: number) =>
    !differsMore(frames[a]!, frames[b]!, mostUnderPointers) && between(a, b).length === 0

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
    if (last !== undefined && isSame(last.to, run.from)) runs.splice(-1, 1, { from: last.from, to: run.to })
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

  const isButton = ({ w, h }: Patch) => w > oneLine && h > 12 && w < button.w && h < button.h
  const isOn = (box: Box, frame: number) => {
    const pointer = pointers[frame]
    return pointer != null && isNear(box, tipOf(pointer), reach)
  }
  const litAt = (at: number): { readonly box: Patch; readonly step: number } | null => {
    for (let step = Math.max(0, at - 1); step < Math.min(acts.length, at + Math.ceil(rate / 2)); step += 1) {
      const box = acts[step]!.find((patch) => isButton(patch) && (isOn(patch, step) || isOn(patch, step + 1)))
      if (box !== undefined) return { box, step }
    }
    return null
  }
  const wasOn = (box: Box, step: number) =>
    step >= rested && Array.from({ length: rested + 1 }, (_, back) => step - back).every((frame) => isOn(box, frame))
  const isWritten = (from: number, to: number, found: readonly Patch[]) => {
    const { w, h, count } = around(found)
    let [right, steps] = [0, 0]
    for (const step of acts.slice(from, to).filter((each) => each.length > 0)) {
      const { x, w: wide } = around(step)
      if (wide > fewLetters) continue
      if (right > 0 && x + wide > right + 1) steps += 1
      right = Math.max(right, x + wide)
    }
    return steps >= leastSteps && count < solid * w * h
  }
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
    const typed = writes(found) && run.from - before.to > rate / 2 && isWritten(before.to, run.from, found)
    const by = !typed && box.w > pageLike.w && box.h > pageLike.h ? scrolledBy(reel, first, last, box) : 0
    const pointer = pointers[before.to] ?? null
    const spot = pointer === null ? null : tipOf(pointer)
    const lit = typed || by !== 0 ? null : litAt(before.to)
    const isThere = (patch: Patch) => lit !== null && isNear(lit.box, middleOf(patch), reach)
    const isPress = lit !== null && wasOn(lit.box, lit.step) && acts[lit.step]!.every(isThere) && !found.every(isThere)
    return {
      from: before.to,
      to: run.from,
      did: typed ? "typed" : by === 0 ? "changed" : "scrolled",
      box,
      by,
      pointer: spot,
      pressed: isPress ? lit.box : null,
      lit: isPress ? null : (lit?.box ?? null),
      waited: typed ? null : waitedIn(acts.slice(before.to, run.from), spot),
    }
  })
  const stills = runs.map((run, at): Still => {
    const like = runs.slice(0, at).findIndex(({ to }) => isSame(to, run.to))
    return { ...run, like: like < 0 ? null : like }
  })
  return { stills, events, pointers, touches: touchedIn(reel, pointing, runs) }
}
