import type { Rect } from "./layout-problems.js"

export type Spin = { readonly rotation: number; readonly cx: number; readonly cy: number }

export function turn(x: number, y: number, spin: Spin): { readonly x: number; readonly y: number } {
  if (spin.rotation % 360 === 0) return { x, y }
  const angle = (spin.rotation * Math.PI) / 180
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const dx = x - spin.cx
  const dy = y - spin.cy
  return { x: spin.cx + dx * cos - dy * sin, y: spin.cy + dx * sin + dy * cos }
}

export function mapRect(spins: readonly Spin[], rect: Rect): Rect {
  if (spins.every((spin) => spin.rotation % 360 === 0)) return rect
  let left = Infinity
  let top = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const px of [rect.x, rect.x + rect.w])
    for (const py of [rect.y, rect.y + rect.h]) {
      const point = spins.reduceRight((at, spin) => turn(at.x, at.y, spin), { x: px, y: py })
      left = Math.min(left, point.x)
      top = Math.min(top, point.y)
      maxX = Math.max(maxX, point.x)
      maxY = Math.max(maxY, point.y)
    }
  return { x: left, y: top, w: maxX - left, h: maxY - top }
}
