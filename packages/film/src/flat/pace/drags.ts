import type { Plan } from "../plan/plan.js"
import { type Place, placeOf } from "../plan/stand.js"

type Moving = { readonly layer: string; readonly start: number; readonly end: number }

const alike = 0.02
const tiny = 0.01

const middleOf = ({ x, y, w, h }: Place) => ({ x: x + w / 2, y: y + h / 2 })

export function dragIn({ where, shot }: Plan, order: readonly string[], all: readonly Moving[]) {
  const seen = all
    .flatMap(({ layer, start, end }) => {
      const [from, to] = [where(layer, start), where(layer, end)]
      if (from === undefined || to === undefined) return []
      const [was, now] = [placeOf(from), placeOf(to)]
      const by = { x: middleOf(now).x - middleOf(was).x, y: middleOf(now).y - middleOf(was).y }
      return [{ layer, was, by }]
    })
    .toSorted((one, other) => order.indexOf(one.layer) - order.indexOf(other.layer))
  const near = alike * shot.size.w
  const top = seen.pop()
  if (top === undefined || Math.hypot(top.by.x, top.by.y) < near) return undefined
  const { x, y } = middleOf(top.was)
  const held = seen.findLast(
    ({ was, by }) =>
      Math.hypot(by.x - top.by.x, by.y - top.by.y) < near &&
      was.w * was.h > top.was.w * top.was.h &&
      x > was.x &&
      x < was.x + was.w &&
      y > was.y &&
      y < was.y + was.h,
  )?.layer
  const isHand = top.was.w * top.was.h < tiny * shot.size.w * shot.size.h
  return held === undefined ? undefined : { held, ...(isHand ? { hand: top.layer } : {}) }
}
