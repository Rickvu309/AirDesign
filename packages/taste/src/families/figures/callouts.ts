import type { Flat } from "./camera.js"
import type { Tally } from "./depth.js"
import { figureFacts as f } from "./facts.js"
import { crosses, faults, spread } from "./callout-spread.js"
import { type Side, stepOrder, stepSplits } from "./callout-steps.js"

type Hull = {
  readonly part: string
  readonly points: readonly Flat[]
  readonly clear?: true
  readonly anchor?: Flat
}
export type Labels = {
  readonly w: number
  readonly gap: number
  readonly space: number
  readonly line: number
  readonly inset: number
  readonly heights: readonly number[]
  readonly steps?: readonly (number | undefined)[]
  readonly single?: true
}
export type { Side }
export type Callout = {
  readonly on: string
  readonly side: Side
  readonly point: Flat
  readonly end: Flat
  readonly label: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
}
type Bounds = { readonly minX: number; readonly minY: number; readonly maxX: number; readonly maxY: number }
type Room = { readonly w: number; readonly h: number; readonly pad: number }

function boundsOf(points: readonly Flat[]): Bounds {
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, y] of points)
    [minX, minY, maxX, maxY] = [Math.min(minX, x), Math.min(minY, y), Math.max(maxX, x), Math.max(maxY, y)]
  return { minX, minY, maxX, maxY }
}

function inside([x, y]: Flat, ring: readonly Flat[]) {
  let hit = false
  for (let at = 0, back = ring.length - 1; at < ring.length; back = at++) {
    const [xa, ya] = ring[at]!
    const [xb, yb] = ring[back]!
    if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) hit = !hit
  }
  return hit
}

function clearance([x, y]: Flat, ring: readonly Flat[]) {
  let least = Infinity
  for (let at = 0, back = ring.length - 1; at < ring.length; back = at++) {
    const [xa, ya] = ring[back]!
    const [xb, yb] = ring[at]!
    const [dx, dy] = [xb - xa, yb - ya]
    const length = dx * dx + dy * dy
    const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((x - xa) * dx + (y - ya) * dy) / length))
    least = Math.min(least, Math.hypot(x - xa - t * dx, y - ya - t * dy))
  }
  return least
}

const meets = (a: Bounds, b: Bounds) => a.minX <= b.maxX && b.minX <= a.maxX && a.minY <= b.maxY && b.minY <= a.maxY

export function shownPoint(hulls: readonly Hull[], part: string, least: number, tally: Tally): Flat | undefined {
  const own = hulls.flatMap((hull, at) => (hull.part === part ? [at] : []))
  const fixed = own.map((at) => hulls[at]!.anchor).find((anchor) => anchor !== undefined)
  if (fixed !== undefined) return fixed
  let best: { readonly point: Flat; readonly room: number } | undefined
  for (const at of own) {
    const ring = hulls[at]!.points
    const box = boundsOf(ring)
    const over = hulls
      .slice(at + 1)
      .filter((hull) => hull.part !== part && hull.clear !== true)
      .map(({ points }) => ({ points, box: boundsOf(points) }))
      .filter((hull) => meets(hull.box, box))
    const cost = ring.length + over.reduce((sum, { points }) => sum + points.length, 0)
    const steps = f.sampleSteps
    tally.work += (steps + 1) ** 2 * cost * 2
    for (let i = 0; i <= steps; i++)
      for (let j = 0; j <= steps; j++) {
        const point: Flat = [
          box.minX + ((box.maxX - box.minX) * i) / steps,
          box.minY + ((box.maxY - box.minY) * j) / steps,
        ]
        if (!inside(point, ring) || over.some(({ points }) => inside(point, points))) continue
        const room = Math.min(clearance(point, ring), ...over.map(({ points }) => clearance(point, points)))
        if (room >= least && (best === undefined || room > best.room)) best = { point, room }
      }
  }
  return best?.point
}

function stacked(
  order: readonly number[],
  want: readonly number[],
  heights: readonly number[],
  { band, space, line }: { readonly band: number; readonly space: number; readonly line: number },
) {
  const tops = order.map((at) => want[at]! - Math.min(heights[at]!, line) / 2)
  for (let k = order.length - 1; k >= 0; k--) {
    const below = k === order.length - 1 ? band : tops[k + 1]! - space
    tops[k] = Math.min(tops[k]!, below - heights[order[k]!]!)
  }
  for (let k = 0; k < order.length; k++) {
    const above = k === 0 ? 0 : tops[k - 1]! + heights[order[k - 1]!]! + space
    tops[k] = Math.max(tops[k]!, above)
  }
  return new Map(order.map((at, k) => [at, tops[k]!]))
}

export function arrange(
  drawing: readonly Flat[],
  anchors: readonly Flat[],
  names: readonly string[],
  room: Room,
  labels?: Labels,
  spots?: readonly (readonly Flat[] | undefined)[],
) {
  const { minX, minY, maxX, maxY } = boundsOf(drawing)
  const [spanX, spanY] = [Math.max(maxX - minX, f.slack), Math.max(maxY - minY, f.slack)]
  const shown = labels !== undefined && anchors.length > 0
  const middle = (minX + maxX) / 2
  const single = labels?.single === true
  const sides: Side[] = anchors.map(([x]) => (x < middle ? "left" : "right"))
  if (single) sides.fill(sides.filter((side) => side === "right").length * 2 >= sides.length ? "right" : "left")
  const need = (side: Side, of: readonly Side[] = sides) =>
    of.reduce((sum, each, at) => (each === side ? sum + labels!.heights[at]! + labels!.space : sum), -labels!.space)
  const moves = (from: Side) => {
    const mine = sides.flatMap((each, at) => (each === from ? [at] : []))
    if (mine.length < 2 || need(from) <= room.h) return false
    const nearest = mine.reduce((a, b) =>
      Math.abs(anchors[a]![0] - middle) <= Math.abs(anchors[b]![0] - middle) ? a : b,
    )
    sides[nearest] = from === "left" ? "right" : "left"
    return true
  }
  if (shown && !single) for (let turns = 0; turns < anchors.length && (moves("left") || moves("right")); turns++);
  const aside = labels === undefined ? 0 : labels.w + labels.gap
  const sized = (sides: readonly Side[]) => {
    const columns = shown ? (["left", "right"] as const).filter((side) => sides.includes(side)) : []
    const scale = Math.min((room.w - columns.length * aside - 2 * room.pad) / spanX, (room.h - 2 * room.pad) / spanY)
    const [drawnW, drawnH] = [spanX * scale + 2 * room.pad, spanY * scale + 2 * room.pad]
    const start = (room.w - drawnW - columns.length * aside) / 2
    const drawLeft = start + (columns.includes("left") ? aside : 0)
    const [inX, inY] = [drawLeft + room.pad, (room.h - drawnH) / 2 + room.pad]
    const place = ([x, y]: Flat): Flat => [(x - minX) * scale + inX, (y - minY) * scale + inY]
    return { columns, place, start, drawLeft, drawnW, scale }
  }
  if (!shown) return { place: sized(sides).place, callouts: [] as readonly Callout[] }
  const steps = labels.steps ?? anchors.map(() => undefined)
  const reach = { crowd: labels.line, graze: labels.line / 2 }
  const laid = (sides: readonly Side[], ordered: boolean) => {
    const { columns, place, start, drawLeft, drawnW, scale } = sized(sides)
    const points = anchors.map(place)
    const columnX = (side: Side) => (side === "left" ? start : drawLeft + drawnW + labels.gap)
    const edgeX = (side: Side) =>
      side === "left" ? columnX(side) + labels.w + labels.inset : columnX(side) - labels.inset
    const endOf = (at: number, top: number): Flat => [
      edgeX(sides[at]!),
      top + Math.min(labels.heights[at]!, labels.line) / 2,
    ]
    const lead = (points: readonly Flat[], tops: ReadonlyMap<number, number>) =>
      points.map((point, at): readonly [Flat, Flat] => [point, endOf(at, tops.get(at)!)])
    const stack = (points: readonly Flat[]) => {
      const tops = new Map<number, number>()
      for (const side of columns) {
        const byHeight = sides
          .flatMap((each, at) => (each === side ? [at] : []))
          .sort((a, b) => points[a]![1] - points[b]![1])
        const order = ordered ? [...stepOrder(byHeight, steps)] : byHeight
        const want = points.map(([, y]) => y)
        let placed = stacked(order, want, labels.heights, { band: room.h, space: labels.space, line: labels.line })
        const leader = (at: number): readonly [Flat, Flat] => [endOf(at, placed.get(at)!), points[at]!]
        const crossing = () => {
          for (let k = 0; k < order.length; k++)
            for (let l = k + 1; l < order.length; l++)
              if (crosses(leader(order[k]!), leader(order[l]!))) return [k, l] as const
          return undefined
        }
        for (
          let turns = 0, pair = ordered ? undefined : crossing();
          pair !== undefined && turns < order.length ** 2;
          turns++, pair = crossing()
        ) {
          const [k, l] = pair
          ;[order[k], order[l]] = [order[l]!, order[k]!]
          placed = stacked(order, want, labels.heights, { band: room.h, space: labels.space, line: labels.line })
        }
        for (const [at, y] of placed) tops.set(at, y)
      }
      return tops
    }
    return { sides, scale, place, points, columnX, endOf, lead, stack }
  }
  const fits = (of: readonly Side[]) =>
    (["left", "right"] as const).every(
      (side) => of.filter((each) => each === side).length < 2 || need(side, of) <= room.h,
    )
  const base = laid(sides, false)
  const spanOf = (leaders: readonly (readonly [Flat, Flat])[]) =>
    leaders.reduce((sum, [[x0, y0], [x1, y1]]) => sum + Math.hypot(x1 - x0, y1 - y0), 0)
  const reach0 = spanOf(base.lead(base.points, base.stack(base.points)))
  const tried = (single ? [] : stepSplits(sides, steps))
    .filter(fits)
    .map((each) => {
      const layout = laid(each, true)
      const leaders = layout.lead(layout.points, layout.stack(layout.points))
      const tangled = leaders.some((a, k) => leaders.slice(k + 1).some((b) => crosses(a, b)))
      const tally = faults(layout.points, leaders, names, reach).reduce((sum, each) => sum + each, 0)
      return { layout, tangled, tally, length: spanOf(leaders) }
    })
    .filter(({ layout, tangled, length }) => !tangled && layout.scale >= base.scale && length <= reach0)
    .toSorted((a, b) => a.tally - b.tally || a.length - b.length)
  const chosen = tried[0]?.layout ?? base
  const choices = anchors.map((_, at) => spots?.[at]?.map(chosen.place) ?? [])
  const { points: dots, tops } = spread(chosen.points, choices, names, chosen.lead, chosen.stack, reach)
  const callouts = anchors.map((_, at): Callout => ({
    on: names[at]!,
    side: chosen.sides[at]!,
    point: dots[at]!,
    end: chosen.endOf(at, tops.get(at)!),
    label: { x: chosen.columnX(chosen.sides[at]!), y: tops.get(at)!, w: labels.w, h: labels.heights[at]! },
  }))
  return { place: chosen.place, callouts }
}
