import { inside } from "./drawn.ts"
import type { Bitmap, Box, Plate } from "./kinds.ts"
import type { Region } from "./regions.ts"

export type Fitted = { readonly box: Box; readonly radius: Plate["radius"] }
type Spot = readonly [x: number, y: number]
type Sides = { readonly left: boolean; readonly right: boolean; readonly top: boolean; readonly low: boolean }

const cornerShare = 1 - Math.PI / 4
const mostBad = 0.02
const mostGrown = 3
const leastRadius = 2.5
const alike = 0.25
const leastSeen = 14

export type Gone = (column: number, row: number) => boolean

function rimSpots({ w, h }: Region, gone: Gone, cut: Sides): Spot[] {
  const spots: Spot[] = []
  for (let row = 0; row < h; row += 1) {
    let [from, to] = [0, w - 1]
    while (from < w && gone(from, row)) from += 1
    while (to > from && gone(to, row)) to -= 1
    if (from > to) continue
    if (!cut.left || from > 0) spots.push([from, row + 0.5])
    if (!cut.right || to < w - 1) spots.push([to + 1, row + 0.5])
  }
  for (let column = 0; column < w; column += 1) {
    let [from, to] = [0, h - 1]
    while (from < h && gone(column, from)) from += 1
    while (to > from && gone(column, to)) to -= 1
    if (from > to) continue
    if (!cut.top || from > 0) spots.push([column + 0.5, from])
    if (!cut.low || to < h - 1) spots.push([column + 0.5, to + 1])
  }
  return spots
}

function circleOf(spots: readonly Spot[]): Fitted | null {
  const count = spots.length
  if (count < 12) return null
  const [mx, my] = [0, 1].map((axis) => spots.reduce((sum, spot) => sum + spot[axis]!, 0) / count) as [number, number]
  let [uu, uv, vv, u, v] = [0, 0, 0, 0, 0]
  for (const [x, y] of spots) {
    const [a, b] = [x - mx, y - my]
    const far = a * a + b * b
    uu += a * a
    uv += a * b
    vv += b * b
    u += (a * far) / 2
    v += (b * far) / 2
  }
  const whole = uu * vv - uv * uv
  if (whole < 1) return null
  const [a, b] = [(u * vv - v * uv) / whole, (v * uu - u * uv) / whole]
  const size = Math.sqrt(a * a + b * b + (uu + vv) / count)
  const box = { x: mx + a - size, y: my + b - size, w: 2 * size, h: 2 * size }
  return { box, radius: [size, size, size, size] }
}

function boxOf({ w, h }: Region, gone: Gone, cut: Sides): Fitted | null {
  const [wide, high] = [cut.left || cut.right ? w : w >> 1, cut.top || cut.low ? h : h >> 1]
  const sizes: number[] = []
  for (const right of [false, true])
    for (const low of [false, true]) {
      if ((right ? cut.right : cut.left) || (low ? cut.low : cut.top)) continue
      let lost = 0
      for (let row = 0; row < high; row += 1) {
        let own = 0
        while (own < wide && gone(right ? w - 1 - own : own, low ? h - 1 - row : row)) own += 1
        if (own === 0) break
        lost += own
      }
      sizes.push(Math.sqrt(lost / cornerShare) + 0.4)
    }
  const size = sizes.reduce((sum, each) => sum + each, 0) / sizes.length
  if (!(size > leastRadius) || sizes.some((each) => Math.abs(each - size) > Math.max(1.5, alike * size))) return null
  const [x, y] = [cut.left ? -size : 0, cut.top ? -size : 0]
  const box = { x, y, w: w - x + (cut.right ? size : 0), h: h - y + (cut.low ? size : 0) }
  const radius = Math.min(size, box.w / 2, box.h / 2)
  return { box, radius: [radius, radius, radius, radius] }
}

function fits({ w, h }: Region, gone: Gone, { box, radius }: Fitted): boolean {
  let bad = 0
  for (let row = 0; row < h; row += 1)
    for (let column = 0; column < w; column += 1) {
      const far = inside(box, radius, column + 0.5, row + 0.5)
      const lost = gone(column, row)
      if ((far > 0.8 && lost) || (far < -0.8 && !lost)) bad += 1
    }
  return bad <= mostBad * w * h + 1
}

export function beyondEdge({ width, height }: Bitmap, region: Region, gone: Gone): Fitted | null {
  const { x, y, w, h } = region
  if (Math.min(w, h) < leastSeen) return null
  const cut = { left: x === 0, right: x + w === width, top: y === 0, low: y + h === height }
  const across = cut.left !== cut.right
  const down = cut.top !== cut.low
  if ((!across && !down) || (cut.left && cut.right) || (cut.top && cut.low)) return null
  const circle = circleOf(rimSpots(region, gone, cut))
  const small = circle !== null && circle.box.w <= mostGrown * Math.max(w, h)
  const whole = [small ? circle : null, boxOf(region, gone, cut)].find(
    (each) => each !== null && fits(region, gone, each),
  )
  if (whole == null) return null
  const [left, top] = [Math.round(whole.box.x), Math.round(whole.box.y)]
  const [wide, high] = [Math.round(whole.box.x + whole.box.w) - left, Math.round(whole.box.y + whole.box.h) - top]
  return { radius: whole.radius, box: { x: x + left, y: y + top, w: wide, h: high } }
}
