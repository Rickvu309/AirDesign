import { apart, type Bitmap, type Box, commonest, type Fill, type Rgb } from "./kinds.ts"

type Slope = Extract<Fill, { kind: "slope" }>

const ring = 2
const alreadyFlat = 4
const rounds = 4
const inside = 6
const mostlyInside = 0.85

type Spot = readonly [x: number, y: number, at: number]

function ringOf({ width, height }: Bitmap, { x, y, w, h }: Box): Spot[] {
  const [left, top] = [Math.max(0, Math.floor(x)), Math.max(0, Math.floor(y))]
  const [right, bottom] = [Math.min(width, Math.ceil(x + w)), Math.min(height, Math.ceil(y + h))]
  const spots: Spot[] = []
  for (let row = top; row < bottom; row += 1)
    for (let column = left; column < right; column += 1) {
      const inner = row >= top + ring && row < bottom - ring && column >= left + ring && column < right - ring
      if (!inner) spots.push([column, row, (row * width + column) * 3])
    }
  return spots
}

function planeOf(rgb: Uint8Array, spots: readonly Spot[]): Slope | null {
  const count = spots.length
  if (count < 12) return null
  const [mx, my] = [0, 1].map((axis) => spots.reduce((sum, spot) => sum + spot[axis]!, 0) / count) as [number, number]
  let [xx, xy, yy] = [0, 0, 0]
  for (const [x, y] of spots) {
    xx += (x - mx) ** 2
    xy += (x - mx) * (y - my)
    yy += (y - my) ** 2
  }
  const long = xx * yy - xy * xy
  if (long < 1) return null
  const ways = [0, 1, 2].map((part) => {
    const middle = spots.reduce((sum, [, , at]) => sum + rgb[at + part]!, 0) / count
    let [xv, yv] = [0, 0]
    for (const [x, y, at] of spots) {
      xv += (x - mx) * (rgb[at + part]! - middle)
      yv += (y - my) * (rgb[at + part]! - middle)
    }
    const [across, down] = [(xv * yy - yv * xy) / long, (yv * xx - xv * xy) / long]
    return [middle - across * mx - down * my, across, down] as const
  })
  const each = (at: 0 | 1 | 2) => ways.map((way) => way[at]) as unknown as Rgb
  return { kind: "slope", at: each(0), across: each(1), down: each(2) }
}

const offFrom = ({ at, across, down }: Slope, rgb: Uint8Array, [x, y, cell]: Spot) =>
  Math.max(...[0, 1, 2].map((part) => Math.abs(rgb[cell + part]! - at[part]! - across[part]! * x - down[part]! * y)))

const within = ({ x, y, w, h }: Box, column: number, row: number) =>
  column >= x && row >= y && column < x + w && row < y + h

export function levelled(picture: Bitmap, level: Bitmap, box: Box, lines: readonly Box[]): Slope | null {
  const { rgb, width } = picture
  const spots = ringOf(picture, { x: box.x - ring, y: box.y - ring, w: box.w + 2 * ring, h: box.h + 2 * ring })
  const usual = commonest(
    rgb,
    spots.map(([, , at]) => at / 3),
  )
  if (spots.filter(([, , at]) => apart(rgb, at, usual, 0) <= alreadyFlat).length > mostlyInside * spots.length)
    return null
  let slope: Slope | null = null
  let held = spots
  for (let round = 0; round < rounds; round += 1) {
    slope = planeOf(rgb, held)
    if (slope === null) return null
    const own = slope
    const offs = spots.map((spot) => offFrom(own, rgb, spot))
    const limit = Math.max(inside, offs.toSorted((a, b) => a - b)[Math.floor(spots.length * 0.7)]!)
    held = spots.filter((_, at) => offs[at]! <= limit)
  }
  if (
    slope === null ||
    spots.filter((spot) => offFrom(slope, rgb, spot) <= inside).length < mostlyInside * spots.length
  )
    return null
  const [left, top] = [Math.max(0, Math.floor(box.x)), Math.max(0, Math.floor(box.y))]
  const [right, bottom] = [
    Math.min(width, Math.ceil(box.x + box.w)),
    Math.min(picture.height, Math.ceil(box.y + box.h)),
  ]
  const [mx, my] = [(left + right) / 2, (top + bottom) / 2]
  const others = lines.filter(
    (each) => each !== box && each.x < right && each.y < bottom && each.x + each.w > left && each.y + each.h > top,
  )
  for (let y = top; y < bottom; y += 1)
    for (let x = left; x < right; x += 1) {
      if (!within(box, x, y) && others.some((each) => within(each, x, y))) continue
      for (let part = 0; part < 3; part += 1) {
        const at = (y * width + x) * 3 + part
        const lift = slope.across[part]! * (mx - x) + slope.down[part]! * (my - y)
        level.rgb[at] = Math.min(255, Math.max(0, Math.round(rgb[at]! + lift)))
      }
    }
  return slope
}
