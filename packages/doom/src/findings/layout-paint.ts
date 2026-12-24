import type { Rect, Resolved, ResolvedLine } from "../model/index.js"
import { bottom, right } from "./layout-rects.js"

export function inkOf(line: ResolvedLine, x: number, y: number): Rect {
  const free = Math.max(0, line.w - line.ink)
  const shift = line.align === "center" ? free / 2 : line.align === "right" ? free : 0
  const left = line.label === undefined ? x + line.x + shift : x + line.label.x
  const em = Math.min(line.h, Math.max(...line.runs.map((run) => run.size)))
  return { x: left, y: y + line.y + (line.h - em) / 2, w: x + line.x + shift + line.ink - left, h: em }
}

export const filled = (node: Resolved) => node.fills.some((paint) => paint.opacity > 0)
export const painted = (node: Resolved) => filled(node) || node.strokes.length > 0

export function paintedArea(node: Resolved, box: Rect): readonly Rect[] {
  const sides = node.stroke?.sides
  if (filled(node) || sides === undefined) return [box]
  const { t = 0, r = 0, b = 0, l = 0 } = sides
  return [
    { x: box.x, y: box.y, w: box.w, h: t },
    { x: right(box) - r, y: box.y, w: r, h: box.h },
    { x: box.x, y: bottom(box) - b, w: box.w, h: b },
    { x: box.x, y: box.y, w: l, h: box.h },
  ].filter((strip) => strip.w > 0 && strip.h > 0)
}
