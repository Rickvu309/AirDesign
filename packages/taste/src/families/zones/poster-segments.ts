import type { Point } from "@airdesign/doom"

export type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export type Segment = readonly [Point, Point]

export const span = (from: number, to: number) => [Math.min(from, to), Math.max(from, to)] as const

export const meets = (a: number, b: number, c: number, d: number) => Math.max(a, c) < Math.min(b, d)

export function hits([from, to]: Segment, { x, y, w, h }: Rect) {
  if (from.y === to.y) return from.y > y && from.y < y + h && meets(...span(from.x, to.x), x, x + w)
  return from.x > x && from.x < x + w && meets(...span(from.y, to.y), y, y + h)
}

export function crossed([a, b]: Segment, [c, d]: Segment) {
  if ((a.x === b.x) === (c.x === d.x)) return false
  const [h, v] = a.y === b.y ? [[a, b] as const, [c, d] as const] : [[c, d] as const, [a, b] as const]
  const [left, right] = span(h[0].x, h[1].x)
  const [top, bottom] = span(v[0].y, v[1].y)
  return v[0].x > left && v[0].x < right && h[0].y > top && h[0].y < bottom
}

export function overlap(a: Rect, b: Rect) {
  return meets(a.x, a.x + a.w, b.x, b.x + b.w) && meets(a.y, a.y + a.h, b.y, b.y + b.h)
}

export const distance = ([a, b]: Segment) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)

export function shareAt(segments: readonly Segment[], marker: Rect): number | undefined {
  const centre = { x: marker.x + marker.w / 2, y: marker.y + marker.h / 2 }
  const total = segments.reduce((sum, segment) => sum + distance(segment), 0)
  let walked = 0
  for (const segment of segments) {
    const [a, b] = segment
    const length = distance(segment)
    const along = a.x === b.x ? Math.abs(centre.y - a.y) : Math.abs(centre.x - a.x)
    const on = a.x === b.x ? Math.abs(centre.x - a.x) < 1 : Math.abs(centre.y - a.y) < 1
    if (on && along <= length) return (walked + along) / total
    walked += length
  }
  return undefined
}
