import type { NodeId, Rect, Resolved } from "../model/index.js"
import type { LayoutProblem } from "./layout-problems.js"
import { apart, contains, meet, union } from "./layout-rects.js"
import { spend, type Tally } from "../layout/index.js"

export type Placed = {
  readonly node: Resolved
  readonly box: Rect
  readonly inks: readonly Rect[]
  readonly content: Rect | null
  readonly uncut: Rect | null
  readonly parts: readonly Rect[]
  readonly bounds: Rect
  readonly worded: boolean
  readonly painted: number
}

export type Hides = (words: Rect, from: number, to: number) => boolean

function crossed(back: Placed, front: Placed, tally: Tally, least: number, hides: Hides): Rect | null {
  spend(tally, 30)
  const meets: Rect[] = []
  const add = (a: readonly Rect[], b: readonly Rect[]) => {
    spend(tally, 4 * a.length * b.length)
    for (const one of a)
      for (const two of b) {
        const shared = meet(one, two, least)
        if (shared !== null) meets.push(shared)
      }
  }
  add(back.inks, front.inks)
  const covered = (words: readonly Rect[], content: Rect, { parts }: Placed) => {
    if (parts.length === 0) return add(words, [content])
    spend(tally, 4 * words.length)
    add(
      words.filter((ink) => meet(ink, content, least) !== null),
      parts,
    )
  }
  if (front.content !== null) covered(back.inks, front.content, front)
  spend(tally, front.inks.length)
  const frontInk = union(front.inks)
  if (back.content !== null && frontInk !== null && !contains(back.uncut ?? back.content, frontInk)) {
    spend(tally, 4 * front.inks.length)
    const near = front.inks.filter((ink) => meet(ink, back.content!, least) !== null)
    const parts = back.parts.length === 0 ? [back.content] : back.parts
    spend(tally, 4 * near.length * parts.length)
    for (const ink of near)
      for (const part of parts) {
        const shared = meet(ink, part, least)
        if (shared !== null && !hides(shared, back.painted, front.painted)) meets.push(shared)
      }
  }
  return union(meets)
}

const rounded = (rect: Rect): Rect => ({
  x: Math.round(rect.x),
  y: Math.round(rect.y),
  w: Math.round(rect.w),
  h: Math.round(rect.h),
})

const reach = ({ bounds, content }: Placed) => (content === null ? bounds : union([bounds, content])!)

export function judgeKids(
  found: LayoutProblem[],
  kids: readonly Placed[],
  tally: Tally,
  everyPair: boolean,
  least: number,
  hides: Hides,
): void {
  if (kids.every(({ inks }) => inks.length === 0)) return
  const reaches = kids.map(reach)
  for (let at = 0; at < kids.length; at += 1) {
    const back = kids[at]!
    spend(tally, kids.length - at)
    for (let next = at + 1; next < kids.length; next += 1) {
      const front = kids[next]!
      const near = (back.inks.length > 0 || front.inks.length > 0) && !apart(reaches[at]!, reaches[next]!, least)
      if (!everyPair && !near) continue
      const area = crossed(back, front, tally, least, hides)
      if (area === null) continue
      spend(tally, 60)
      const [node, other] = back.inks.length > 0 ? [back.node.id, front.node.id] : [front.node.id, back.node.id]
      found.push({ code: "overlap", node: node as NodeId, with: other as NodeId, area: rounded(area) })
    }
  }
}
