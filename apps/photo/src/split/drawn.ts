import type { Bitmap, Box, Fill, Plate, Rgb, Shade } from "./kinds.ts"

type Radii = Plate["radius"]

export function inside({ x, y, w, h }: Box, radius: Radii, px: number, py: number): number {
  const [dx, dy] = [px - x - w / 2, py - y - h / 2]
  const r = radius[dy < 0 ? (dx < 0 ? 0 : 1) : dx < 0 ? 3 : 2]
  const [qx, qy] = [Math.abs(dx) - w / 2 + r, Math.abs(dy) - h / 2 + r]
  return r - Math.min(Math.max(qx, qy), 0) - Math.hypot(Math.max(qx, 0), Math.max(qy, 0))
}

export const colourAt = (fill: Fill, x: number, y: number, part: number): number =>
  fill.kind === "flat" ? fill.rgb[part]! : fill.at[part]! + fill.across[part]! * x + fill.down[part]! * y

const clamp = (value: number) => Math.min(1, Math.max(0, value))
const grown = ({ x, y, w, h }: Box, by: number): Box => ({ x: x - by, y: y - by, w: w + 2 * by, h: h + 2 * by })
const rounder = (radius: Radii, by: number): Radii =>
  radius.map((each) => (each === 0 ? 0 : Math.max(0, each + by))) as unknown as Radii

function over(out: Uint8Array, at: number, rgb: Rgb | readonly number[], share: number) {
  for (let part = 0; part < 3; part += 1)
    out[at + part] = Math.min(255, Math.max(0, Math.round(out[at + part]! * (1 - share) + rgb[part]! * share)))
}

const whole = ({ width, height }: Bitmap): Box => ({ x: 0, y: 0, w: width, h: height })

function shaded({ rgb: out, width }: Bitmap, box: Box, radius: Radii, shade: Shade, within: Box) {
  const { rgb, strength, blur, down } = shade
  const reach = Math.ceil(blur)
  const cast = { ...box, y: box.y + down }
  const sigma = Math.max(0.5, blur / 2)
  const [right, bottom] = [within.x + within.w, within.y + within.h]
  for (let y = Math.max(within.y, Math.floor(cast.y - reach)); y < Math.min(bottom, cast.y + cast.h + reach); y += 1)
    for (let x = Math.max(within.x, Math.floor(cast.x - reach)); x < Math.min(right, cast.x + cast.w + reach); x += 1) {
      if (inside(box, radius, x + 0.5, y + 0.5) > 1) continue
      const far = inside(cast, radius, x + 0.5, y + 0.5)
      const share = strength / (1 + Math.exp((-1.7 * far) / sigma))
      if (share > 0.002) over(out, (y * width + x) * 3, rgb, share)
    }
}

export function draw(on: Bitmap, { box, radius, fill, edge, shade }: Plate, within = whole(on)) {
  const { rgb: out, width } = on
  if (shade !== null) shaded(on, box, radius, shade, within)
  const [right, bottom] = [within.x + within.w, within.y + within.h]
  const thick = edge?.thick ?? 0
  const inner = grown(box, -thick)
  const innerRadius = rounder(radius, -thick)
  const colour = [0, 0, 0]
  for (let y = Math.max(within.y, Math.floor(box.y)); y < Math.min(bottom, box.y + box.h); y += 1)
    for (let x = Math.max(within.x, Math.floor(box.x)); x < Math.min(right, box.x + box.w); x += 1) {
      const at = (y * width + x) * 3
      const share = clamp(inside(box, radius, x + 0.5, y + 0.5) + 0.5)
      if (share === 0) continue
      const own = thick === 0 ? share : clamp(inside(inner, innerRadius, x + 0.5, y + 0.5) + 0.5)
      if (edge !== null && own < 1) over(out, at, edge.rgb, edge.dashed ? share / 2 : share)
      for (let part = 0; part < 3; part += 1) colour[part] = colourAt(fill, x, y, part)
      if (own > 0) over(out, at, colour, own)
    }
}
