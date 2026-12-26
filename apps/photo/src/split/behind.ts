import { apart, type Bitmap, type Box } from "./kinds.ts"
import type { Region, Regions } from "./regions.ts"

const level = 1
const oneColour = 3

const alongOf = ({ x, y, w, h }: Region, down: boolean) =>
  down ? { from: y, long: h, side: x, deep: w } : { from: x, long: w, side: y, deep: h }

const joined = (a: Box, b: Box): Box => {
  const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)]
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }
}

export function wholeBehind(picture: Bitmap, { labels, all }: Regions): Regions {
  const known = new Map(all.map((region) => [region.label, region]))
  const labelAt = (x: number, y: number) => labels[y * picture.width + x]!
  const under = (front: Region, end: boolean, down: boolean): Region | undefined => {
    const { x, y, w, h } = front
    const [far, low] = [x + w - 1, y + h - 1]
    const [one, other] = down
      ? [labelAt(x, end ? low : y), labelAt(far, end ? low : y)]
      : [labelAt(end ? far : x, y), labelAt(end ? far : x, low)]
    const back = one === other && one !== front.label ? known.get(one) : undefined
    if (back === undefined) return undefined
    const [own, its] = [alongOf(front, down), alongOf(back, down)]
    const same = Math.abs(own.side - its.side) <= level && Math.abs(own.deep - its.deep) <= 2 * level
    const beyond = end ? its.from + its.long > own.from + own.long : its.from < own.from
    return same && beyond ? back : undefined
  }
  for (const { label } of all.toSorted((a, b) => b.w * b.h - a.w * a.h))
    for (const down of [false, true]) {
      const front = known.get(label)
      if (front === undefined) continue
      const [before, after] = [under(front, false, down), under(front, true, down)]
      const back = after ?? before
      if (back === undefined || before === after) continue
      const other = back === after ? before : undefined
      const { x, y, w, h } = front
      const ends = [y * picture.width + x, (y + h - 1) * picture.width + x + w - 1] as const
      if (other !== undefined && apart(picture.rgb, ends[0] * 3, picture.rgb, ends[1] * 3) > oneColour) continue
      const parts = other === undefined ? [front] : [front, other]
      const box = parts.reduce<Box>(joined, back)
      known.set(back.label, { ...back, ...box, count: back.count + parts.reduce((sum, { count }) => sum + count, 0) })
      if (other === undefined) continue
      known.delete(other.label)
      for (let row = other.y; row < other.y + other.h; row += 1)
        for (let at = row * picture.width + other.x, end = at + other.w; at < end; at += 1)
          if (labels[at] === other.label) labels[at] = back.label
    }
  return { labels, all: [...known.values()] }
}
