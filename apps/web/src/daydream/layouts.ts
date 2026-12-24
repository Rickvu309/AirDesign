import type { Family } from "@/daydream/families"
import type { Room } from "@/daydream/figures/figure"
import { figures } from "@/daydream/figures/registry"
import type { Point } from "@/daydream/player"

export type Layout = {
  readonly head: Room & { readonly most: number; readonly hang?: "bottom" }
  readonly room: Room
  readonly panel?: true
}

const box = (x: number, y: number, width: number, height: number): Room => ({ x, y, width, height })

const layouts: readonly Layout[] = [
  { head: { ...box(38, 30, 500, 92), most: 44 }, room: box(38, 142, 564, 184) },
  { head: { ...box(38, 38, 214, 230), most: 38 }, room: box(290, 40, 312, 284) },
  { head: { ...box(28, 32, 196, 250), most: 35 }, room: box(276, 42, 328, 278), panel: true },
  { head: { ...box(38, 246, 564, 84), most: 44, hang: "bottom" }, room: box(38, 34, 564, 194) },
]

export const layoutAt = (lay: number): Layout => layouts[lay % layouts.length]!

const acrossSlide: readonly Point[] = [
  [40, 60],
  [560, 80],
  [600, 300],
  [120, 310],
]

export function handPath(family: Family, lay: number): readonly Point[] {
  if (figures[family].kind === "full") return acrossSlide
  const { head, room } = layoutAt(lay)
  return [
    [head.x, head.y + 20],
    [head.x + head.width * 0.8, head.y + 26],
    [room.x - 8, room.y - 8],
    [room.x + room.width + 8, room.y + room.height + 8],
    [room.x + room.width * 0.6, room.y + room.height * 0.4],
  ]
}
