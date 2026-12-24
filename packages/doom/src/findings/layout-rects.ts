import type { Rect } from "../model/index.js"

export const crossing = 3

export const right = (rect: Rect) => rect.x + rect.w
export const bottom = (rect: Rect) => rect.y + rect.h

export function union(rects: readonly Rect[]): Rect | null {
  if (rects.length === 0) return null
  const x = Math.min(...rects.map((rect) => rect.x))
  const y = Math.min(...rects.map((rect) => rect.y))
  return { x, y, w: Math.max(...rects.map(right)) - x, h: Math.max(...rects.map(bottom)) - y }
}

export function clipped(a: Rect, b: Rect): Rect {
  const x = Math.max(a.x, b.x)
  const y = Math.max(a.y, b.y)
  return { x, y, w: Math.min(right(a), right(b)) - x, h: Math.min(bottom(a), bottom(b)) - y }
}

export const expanded = ({ x, y, w, h }: Rect, by: number): Rect => ({
  x: x - by,
  y: y - by,
  w: w + by * 2,
  h: h + by * 2,
})

export function meet(a: Rect, b: Rect, least: number): Rect | null {
  const shared = clipped(a, b)
  return shared.w >= least && shared.h >= least ? shared : null
}

const slack = 1e-6

export function apart(a: Rect, b: Rect, least: number): boolean {
  const shared = clipped(a, b)
  return shared.w < least - slack || shared.h < least - slack
}

export const apartFrom = (a: Rect | null, b: Rect | null): boolean =>
  a === null ||
  b === null ||
  right(a) < b.x - slack ||
  right(b) < a.x - slack ||
  bottom(a) < b.y - slack ||
  bottom(b) < a.y - slack

export const contains = (outer: Rect, inner: Rect) =>
  outer.x <= inner.x && outer.y <= inner.y && right(outer) >= right(inner) && bottom(outer) >= bottom(inner)
