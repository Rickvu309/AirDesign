import { type Resolved, roundedRectPath } from "@airdesign/doom"
import { cornersIn, type Matrix } from "./geometry.js"

export type Corners = readonly [number, number, number, number]
export type Size = { readonly w: number; readonly h: number }

const nearly = 0.02
export const square: Corners = [0, 0, 0, 0]

export const cornersOfBox = ({ geometry, radius }: Pick<Resolved, "geometry" | "radius">): Corners | null =>
  geometry === null || geometry.kind === "rect" ? radius : null
const far = 1e5
const beyond = `M${String(-far)} ${String(-far)}H${String(far)}V${String(far)}H${String(-far)}Z`

export const outsideOf = (d: string) => `${beyond}${d}`

export function cutsCleanly([a, b, c, d, e, f]: Matrix, { w, h }: Size, corners: Corners | null, room: Size): boolean {
  if (corners === null) return false
  const spots = cornersIn([a, b, c, d, e, f], { x: 0, y: 0, w, h })
  const [xs, ys] = [spots.map(({ x }) => x), spots.map(({ y }) => y)]
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const reach = Math.max(0, ...corners) * Math.max(Math.hypot(a, b), Math.hypot(c, d))
  if (left + reach <= 0 && top + reach <= 0 && right - reach >= room.w && bottom - reach >= room.h) return true
  if (reach > nearly) return false
  if (Math.min(Math.abs(a) + Math.abs(d), Math.abs(b) + Math.abs(c)) > 1e-6) return false
  const rests = (edge: number, most: number) => edge <= 0 || edge >= most || Math.abs(edge - Math.round(edge)) < nearly
  return rests(left, room.w) && rests(right, room.w) && rests(top, room.h) && rests(bottom, room.h)
}

export function insideBy(inset: number, { w, h }: Size, corners: Corners): string {
  const most = Math.min(w, h) / 2
  const [a, b, c, d] = corners.map((corner) => Math.max(0, Math.min(corner, most) - inset))
  return roundedRectPath(w - 2 * inset, h - 2 * inset, [a!, b!, c!, d!])
}
