import { slideListCopy } from "@/copy/slide-list-copy"
import { dragOrder, keptOf } from "@/editor/slide-list-drag"

export function droppedAt(count: number, held: readonly number[], at: number): number | null {
  const drag = { count, held: held.toSorted((a, b) => a - b) }
  const place = keptOf(drag).filter((index) => index < at).length
  return dragOrder(drag, place).every((index, position) => index === position) ? null : place
}

export function slideMoveMessage(held: readonly number[], at: number): string {
  const first = at - held.filter((index) => index < at).length
  return held.length === 1
    ? slideListCopy.moved((held[0] ?? first) + 1, first + 1)
    : slideListCopy.movedSeveral(held.length, first + 1)
}
