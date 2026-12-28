import type { Box } from "../photo-wire.ts"
import type { Shot } from "./film.ts"
import type { Moments } from "./moments.ts"
import { isCaret } from "./pointer.ts"
import { around, changed, patchesIn, type Reel } from "./reel.ts"

export type Cleared = { readonly shot: Shot; readonly at: number; readonly pointer: Box | null }
type Pair = { readonly base: number; readonly donor: number; readonly hole: Box; readonly down: number }

const room = 7
const rim = 3
const mostRim = 14
const mostRimOff = 4
const mostDonors = 3
const mostPairs = 4
const shows = 14
const pointerSlack = 2

function holeOf({ width, height }: Reel, pointer: Box): Box {
  const [x, y] = [Math.max(0, pointer.x - room), Math.max(0, pointer.y - room)]
  const [right, low] = [
    Math.min(width, pointer.x + pointer.w + room + 2),
    Math.min(height, pointer.y + pointer.h + room + 4),
  ]
  return { x, y, w: right - x, h: low - y }
}

const meets = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const inside = ({ x, y, w, h }: Box, px: number, py: number) => px >= x && px < x + w && py >= y && py < y + h

function* cells({ x, y, w, h }: Box, width: number, height: number, out = 0): Generator<readonly [number, number]> {
  for (let py = Math.max(0, y - out); py < Math.min(height, y + h + out); py += 1)
    for (let px = Math.max(0, x - out); px < Math.min(width, x + w + out); px += 1) yield [px, py]
}

function usualSize(pointers: Moments["pointers"]): { readonly w: number; readonly h: number } {
  const seen = [...new Set(pointers)].filter((each) => each !== null)
  const middle = (sides: readonly number[]) => sides.toSorted((a, b) => a - b)[Math.floor(sides.length / 2)] ?? 0
  return { w: middle(seen.map(({ w }) => w)), h: middle(seen.map(({ h }) => h)) }
}

function pairsIn(reel: Reel, { stills, pointers, touches }: Moments, at: number): Pair[] {
  const { frames, width, height } = reel
  const own = stills[at]!
  const group = own.like ?? at
  const runs = [own, ...stills.filter((still, each) => each !== at && (still.like ?? each) === group)]
  const last = own.to
  const lastHole = holeOf(reel, pointers[last]!)
  const donors: number[] = []
  for (const { from, to } of runs)
    for (let frame = to; frame > from && donors.length < mostDonors; frame -= 1) {
      const hole = holeOf(reel, pointers[frame]!)
      if (![lastHole, ...donors.map((each) => holeOf(reel, pointers[each]!))].some((other) => meets(hole, other)))
        donors.push(frame)
    }
  const size = usualSize(pointers)
  const onlyPointer = (at: number, other: number) => {
    const hole = holeOf(reel, pointers[at]!)
    for (const [px, py] of cells(hole, width, height, rim))
      if (!inside(hole, px, py)) {
        const cell = py * width + px
        if (Math.abs(frames[at]![cell]! - frames[other]![cell]!) > mostRim) return false
      }
    const seen = changed(reel, frames[at]!, frames[other]!).map((cell, spot) =>
      inside(hole, spot % width, Math.floor(spot / width)) ? cell : 0,
    )
    const { w, h } = around(patchesIn(reel, seen, 2).filter((patch) => patch.count > pointerSlack && !isCaret(patch)))
    const own = pointers[at]!
    return w <= Math.max(own.w, size.w) + pointerSlack && h <= Math.max(own.h, size.h) + pointerSlack
  }
  return donors
    .filter((donor) => !touches.some(({ at: touch, box }) => donor < touch && touch <= last && meets(lastHole, box)))
    .filter((donor) => onlyPointer(last, donor) && onlyPointer(donor, last))
    .flatMap((donor): Pair[] => [
      { base: last, donor, hole: lastHole, down: 0 },
      { base: donor, donor: last, hole: holeOf(reel, pointers[donor]!), down: 0 },
    ])
    .slice(0, mostPairs)
}

function scrolledIn(reel: Reel, { stills, events, pointers }: Moments, at: number): Pair[] {
  const base = stills[at]!.to
  const hole = holeOf(reel, pointers[base]!)
  const [came, goes] = [events[at - 1], events[at]]
  const tries = [
    ...(came?.did === "scrolled" ? [{ box: came.box, donor: stills[at - 1]!.to, down: came.by }] : []),
    ...(goes?.did === "scrolled" ? [{ box: goes.box, donor: stills[at + 1]!.to, down: -goes.by }] : []),
  ]
  return tries.flatMap(({ box, donor, down }) => {
    const there = { ...hole, y: hole.y + down }
    const held = [hole, there].every((each) => each.y - rim >= box.y && each.y + each.h + rim <= box.y + box.h)
    return held && !meets(there, holeOf(reel, pointers[donor]!)) ? [{ base, donor, hole, down }] : []
  })
}

const wider = ({ x, y, w, h }: Box, by: number, { width, height }: Shot): Box => {
  const [left, top] = [Math.floor(x * by), Math.floor(y * by)]
  return {
    x: left,
    y: top,
    w: Math.min(width, Math.ceil((x + w) * by)) - left,
    h: Math.min(height, Math.ceil((y + h) * by)) - top,
  }
}

function rimOff(base: Shot, donor: Shot, hole: Box, down: number): number {
  const { width, height } = base
  let [off, count] = [0, 0]
  for (const [px, py] of cells(hole, width, height, rim)) {
    if (inside(hole, px, py)) continue
    if (py + down < 0 || py + down >= height) return Number.POSITIVE_INFINITY
    const [at, from] = [(py * width + px) * 3, ((py + down) * width + px) * 3]
    for (let part = 0; part < 3; part += 1) off += Math.abs(base.rgb[at + part]! - donor.rgb[from + part]!)
    count += 3
  }
  return off / count
}

function filled(base: Shot, donor: Shot, hole: Box, down: number, slack: number): Shot | null {
  const { width, height } = base
  const downs = Array.from({ length: 2 * slack + 1 }, (_, at) => down - slack + at)
  const offs = downs.map((each) => rimOff(base, donor, hole, each))
  const least = Math.min(...offs)
  if (!(least <= mostRimOff)) return null
  const by = downs[offs.indexOf(least)]!
  const rgb = Uint8Array.from(base.rgb)
  for (let row = hole.y; row < hole.y + hole.h; row += 1) {
    const from = ((row + by) * width + hole.x) * 3
    rgb.set(donor.rgb.subarray(from, from + hole.w * 3), (row * width + hole.x) * 3)
  }
  return { rgb, width, height }
}

function showsIn({ rgb, width, height }: Shot, hole: Box): boolean {
  const first = (hole.y * width + hole.x) * 3
  for (const [px, py] of cells(hole, width, height)) {
    const at = (py * width + px) * 3
    for (let part = 0; part < 3; part += 1) if (Math.abs(rgb[at + part]! - rgb[first + part]!) > shows) return true
  }
  return false
}

export async function clearedAt(
  reel: Reel,
  moments: Moments,
  at: number,
  shot: (frame: number) => Promise<Shot>,
): Promise<Cleared> {
  const last = moments.stills[at]!.to
  const pointer = moments.pointers[last] ?? null
  if (pointer === null) return { shot: await shot(last), at: last, pointer: null }
  for (const { base, donor, hole, down } of [...pairsIn(reel, moments, at), ...scrolledIn(reel, moments, at)]) {
    const [one, other] = [await shot(base), await shot(donor)]
    const by = one.width / reel.width
    const done = filled(one, other, wider(hole, by, one), Math.round(down * by), down === 0 ? 0 : Math.ceil(by))
    if (done !== null) return { shot: done, at: base, pointer: null }
  }
  const own = await shot(last)
  const hole = wider(holeOf(reel, pointer), own.width / reel.width, own)
  return { shot: own, at: last, pointer: showsIn(own, hole) ? hole : null }
}
