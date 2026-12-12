import type { LayoutBox, NodeId } from "../model/index.js"
import { apply, boxMatrix, identity, unfittedBox } from "../model/index.js"
import type { Size } from "./leaf-sizes.js"

type Placed = { readonly id: NodeId; readonly box: LayoutBox }

export function groupSize(kids: readonly Placed[], size: Size): Size {
  if (!kids.some(({ box }) => box.rotation % 360 !== 0 || box.fit !== undefined)) return size
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  let restW = 0
  let restH = 0
  for (const { box } of kids) {
    const rest = unfittedBox(box)
    restW = Math.max(restW, rest.x + (box.fit === undefined ? box.w : box.fit.pivot.x * 2))
    restH = Math.max(restH, rest.y + (box.fit === undefined ? box.h : box.fit.pivot.y * 2))
    const matrix = boxMatrix(identity, box)
    for (const corner of [
      { x: 0, y: 0 },
      { x: box.w, y: 0 },
      { x: 0, y: box.h },
      { x: box.w, y: box.h },
    ]) {
      const point = apply(matrix, corner)
      left = Math.min(left, point.x)
      top = Math.min(top, point.y)
      right = Math.max(right, point.x)
      bottom = Math.max(bottom, point.y)
    }
  }
  return {
    w: right - left,
    h: bottom - top,
    fit: { origin: { x: left, y: top }, pivot: { x: restW / 2, y: restH / 2 } },
  }
}
