import { measureWith, textFromMarkdown } from "@airdesign/doom"
import type { Point } from "../../../tree/index.js"
import type { Side } from "../../../parts/index.js"
import { styles } from "../../../variables/index.js"

const measureLabel = measureWith({})
const labelThemes = styles.flatMap(({ theme, variants }) => [theme, ...variants.map(({ theme }) => theme)])

export type LabelBox = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
export type Segment = readonly [Point, Point]

export function labelSize(words: string) {
  const text = textFromMarkdown(words, "caption")
  const sizes = labelThemes.map((theme) => measureLabel(text, theme, null))
  return { w: Math.max(...sizes.map(({ w }) => w)), h: Math.max(...sizes.map(({ h }) => h)) }
}

export function labelBox(x: number, y: number, w: number, h: number, side: Side, gap: number): LabelBox {
  return {
    x: side === "left" ? x - w - gap : side === "right" ? x + gap : x - w / 2,
    y: side === "above" ? y - h - gap : side === "below" ? y + gap : y - h / 2,
    w,
    h,
  }
}

export const distanceBetween = (a: LabelBox, b: LabelBox) =>
  Math.hypot(Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w), Math.max(0, a.y - b.y - b.h, b.y - a.y - a.h))
export const distanceToBox = (box: LabelBox, [x, y]: Point) => distanceBetween(box, { x, y, w: 0, h: 0 })

function crossesLabel([a, b]: Segment, box: LabelBox): boolean {
  const first = Math.max(box.y, Math.min(a[1], b[1]))
  const last = Math.min(box.y + box.h, Math.max(a[1], b[1]))
  if (first > last) return false
  const xAt = (y: number) => a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])
  const [from, to] = a[1] === b[1] ? [a[0], b[0]] : [xAt(first), xAt(last)]
  return Math.min(from, to) <= box.x + box.w && Math.max(from, to) >= box.x
}

export const between = ([a, b]: Segment, share: number): Point => [
  a[0] + (b[0] - a[0]) * share,
  a[1] + (b[1] - a[1]) * share,
]
export const delta = ([ax, ay]: Point, [bx, by]: Point): Point => [bx - ax, by - ay]
const dot = ([ax, ay]: Point, [bx, by]: Point) => ax * bx + ay * by

export function lineClearance(segment: Segment, box: LabelBox): number {
  if (crossesLabel(segment, box)) return 0
  const [a, b] = segment
  const along = delta(a, b)
  const lengthSquared = dot(along, along)
  const corners = [box.x, box.x + box.w].flatMap((x) =>
    [box.y, box.y + box.h].map((y) => {
      const share = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, dot(delta(a, [x, y]), along) / lengthSquared))
      const [px, py] = between(segment, share)
      return Math.hypot(px - x, py - y)
    }),
  )
  return Math.min(distanceToBox(box, a), distanceToBox(box, b), ...corners)
}

export function awayFrom(segment: Segment, at: Point, other: Point): Point | undefined {
  const [dx, dy] = delta(...segment)
  const length = Math.hypot(dx, dy)
  if (length === 0) return undefined
  const normal: Point = [dy / length, -dx / length]
  const side = dot(normal, delta(other, at))
  if (side === 0) return undefined
  return side > 0 ? normal : [-normal[0], -normal[1]]
}
